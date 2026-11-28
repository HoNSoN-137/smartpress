import io
from pathlib import Path

import torch
from PIL import Image
from torch import nn
from torchvision import models, transforms
from model_service.pytorch_model_service import PTServingBaseService


class SmartPressService(PTServingBaseService):
    def __init__(self, model_name, model_path):
        super().__init__(model_name, model_path)
        checkpoint_path = Path(model_path)
        if checkpoint_path.is_dir():
            checkpoint_path = checkpoint_path / "resnet18.pt"
        checkpoint = torch.load(checkpoint_path, map_location="cpu")
        self.labels = checkpoint["labels"]
        self.transform = transforms.Compose([
            transforms.Resize(256),
            transforms.CenterCrop(checkpoint["input_size"]),
            transforms.ToTensor(),
            transforms.Normalize(checkpoint["mean"], checkpoint["std"]),
        ])
        self.model = models.resnet18(weights=None)
        self.model.fc = nn.Linear(self.model.fc.in_features, len(self.labels))
        self.model.load_state_dict(checkpoint["state_dict"])
        self.model.eval()
        torch.set_num_threads(2)

    def _preprocess(self, data):
        preprocessed_data = {}
        for field, files in data.items():
            batch = []
            for file_content in files.values():
                stream = file_content if hasattr(file_content, "read") else io.BytesIO(file_content)
                with Image.open(stream) as image:
                    batch.append(self.transform(image.convert("RGB")))
            if not batch:
                raise ValueError(f"No image provided for field: {field}")
            preprocessed_data[field] = torch.stack(batch)
        return preprocessed_data

    def _inference(self, data):
        with torch.inference_mode():
            return {field: self.model(images) for field, images in data.items()}

    def _postprocess(self, data):
        output = {}
        for field, logits in data.items():
            probabilities = torch.softmax(logits, dim=1).tolist()
            predictions = []
            for row in probabilities:
                scores = sorted(
                    [[label, round(float(score), 8)] for label, score in zip(self.labels, row)],
                    key=lambda item: item[1],
                    reverse=True,
                )
                predictions.append({"predicted_label": scores[0][0], "scores": scores})
            output[field] = predictions[0] if len(predictions) == 1 else predictions
        return output
