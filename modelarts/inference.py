import argparse
import io
import json
import os
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from PIL import Image
from torch import nn
from torchvision import models, transforms


MAX_BODY_BYTES = 20 * 1024 * 1024


class Classifier:
    def __init__(self, model_dir):
        model_dir = Path(model_dir)
        checkpoint = torch.load(model_dir / "resnet18.pt", map_location="cpu")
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

    def predict(self, image_bytes):
        with Image.open(io.BytesIO(image_bytes)) as image:
            tensor = self.transform(image.convert("RGB")).unsqueeze(0)
        with torch.inference_mode():
            probabilities = torch.softmax(self.model(tensor), dim=1)[0]
        scores = [
            {"label": label, "score": round(float(score), 8)}
            for label, score in zip(self.labels, probabilities.tolist())
        ]
        scores.sort(key=lambda item: item["score"], reverse=True)
        return {
            "predicted_label": scores[0]["label"],
            "scores": scores,
        }


def parse_images(content_type, body):
    message = BytesParser(policy=policy.default).parsebytes(
        f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("ascii") + body
    )
    if not message.is_multipart():
        raise ValueError("Expected multipart/form-data")
    images = []
    for part in message.iter_parts():
        filename = part.get_filename()
        name = part.get_param("name", header="content-disposition")
        if filename or name == "images":
            payload = part.get_payload(decode=True)
            if payload:
                images.append(payload)
    if not images:
        raise ValueError("No image file was provided")
    return images


class Handler(BaseHTTPRequestHandler):
    classifier = None

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?", 1)[0] in ("/health", "/healthz"):
            self.send_json(200, {"status": "ok"})
            return
        self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY_BYTES:
                raise ValueError("Invalid request size")
            body = self.rfile.read(length)
            images = parse_images(self.headers.get("Content-Type", ""), body)
            predictions = [self.classifier.predict(image) for image in images]
            self.send_json(200, predictions[0] if len(predictions) == 1 else {"predictions": predictions})
        except Exception as error:
            print(f"prediction error: {type(error).__name__}: {error}", flush=True)
            self.send_json(400, {"error": "Invalid image-classification request"})

    def log_message(self, format, *args):
        print(f"{self.address_string()} - {format % args}", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", default=os.environ.get("SMARTPRESS_MODEL_DIR", str(Path(__file__).parent)))
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8080")))
    args = parser.parse_args()
    Handler.classifier = Classifier(args.model_dir)
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"SmartPress ModelArts classifier listening on {args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
