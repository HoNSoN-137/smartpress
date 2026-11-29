import argparse
import json
import os
import random
import shutil
import tempfile
import zipfile
from pathlib import Path


EXPECTED_LABELS = [
    "city_motion",
    "crowd_motion",
    "high_motion",
    "low_light",
    "nature_detail",
    "portrait",
    "text_screen",
]
IMAGE_SIZE = 224
MEAN = [0.485, 0.456, 0.406]
STD = [0.229, 0.224, 0.225]


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-zip", default=str(Path(__file__).with_name("smartpress-dataset.zip")))
    parser.add_argument("--data-root", default="")
    parser.add_argument("--output-dir", default=os.environ.get("SMARTPRESS_OUTPUT_DIR", "/home/ma-user/smartpress-output"))
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=0.0001)
    parser.add_argument("--backbone-lr", type=float, default=None)
    parser.add_argument("--classifier-lr", type=float, default=None)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--freeze-backbone", action="store_true")
    mode.add_argument("--partial-finetune", action="store_true")
    parser.add_argument("--unfreeze-from", choices=("layer2", "layer3", "layer4"), default="layer4")
    parser.add_argument("--freeze-batchnorm", action="store_true")
    parser.add_argument("--label-smoothing", type=float, default=0.0)
    parser.add_argument("--patience", type=int, default=5)
    parser.add_argument("--min-delta", type=float, default=0.0001)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--device", choices=("auto", "cpu", "cuda", "mps"), default="auto")
    parser.add_argument("--num-workers", type=int, default=2)
    parser.add_argument("--torch-threads", type=int, default=2)
    args = parser.parse_args()
    if args.epochs < 1 or args.batch_size < 1:
        raise ValueError("--epochs and --batch-size must be positive")
    if args.num_workers < 0 or args.torch_threads < 1:
        raise ValueError("--num-workers cannot be negative and --torch-threads must be positive")
    if args.lr <= 0 or (args.backbone_lr is not None and args.backbone_lr <= 0):
        raise ValueError("Learning rates must be positive")
    if args.classifier_lr is not None and args.classifier_lr <= 0:
        raise ValueError("--classifier-lr must be positive")
    if not 0 <= args.label_smoothing < 1:
        raise ValueError("--label-smoothing must be in [0, 1)")
    if args.patience < 0 or not 0 <= args.min_delta < 1:
        raise ValueError("--patience cannot be negative and --min-delta must be in [0, 1)")
    return args


def prepare_data_root(data_zip, data_root):
    if data_root:
        root = Path(data_root)
        if not (root / "train").is_dir() and (root / "dataset" / "train").is_dir():
            root = root / "dataset"
        if not (root / "train").is_dir() or not (root / "validation").is_dir():
            raise RuntimeError(f"Dataset root does not contain train and validation: {root}")
        return root

    archive = Path(data_zip)
    if not archive.is_file():
        raise FileNotFoundError(archive)
    target = Path(tempfile.mkdtemp(prefix="smartpress-dataset-"))
    with zipfile.ZipFile(archive) as package:
        package.extractall(target)
    root = target / "dataset" if (target / "dataset" / "train").is_dir() else target
    if not (root / "train").is_dir() or not (root / "validation").is_dir():
        raise RuntimeError("Dataset archive does not contain train and validation directories")
    return root


def build_model(weights_path):
    import torch
    from torch import nn
    from torchvision import models

    model = models.resnet18(weights=None)
    state = torch.load(weights_path, map_location="cpu")
    model.load_state_dict(state)
    model.fc = nn.Linear(model.fc.in_features, len(EXPECTED_LABELS))
    return model


def source_clip_id_from_filename(filename):
    stem = Path(filename).stem
    if "__" not in stem:
        raise RuntimeError(f"Frame filename must contain <sourceClipId>__<frame>: {filename}")
    source_clip_id, frame_index = stem.rsplit("__", 1)
    if not source_clip_id or not frame_index.isdigit():
        raise RuntimeError(f"Invalid source-clip frame filename: {filename}")
    return source_clip_id


class ClipGroupedDataset:
    def __init__(self, base_dataset, split_name):
        self.base_dataset = base_dataset
        self.split_name = split_name
        self.classes = list(base_dataset.classes)
        self.samples = []
        self.clip_targets = {}
        for sample, target in base_dataset.samples:
            filename = sample[0] if isinstance(sample, (tuple, list)) else sample
            source_clip_id = source_clip_id_from_filename(filename)
            previous_target = self.clip_targets.setdefault(source_clip_id, target)
            if previous_target != target:
                raise RuntimeError(
                    f"Source clip {source_clip_id} has conflicting labels in {split_name}: "
                    f"{self.classes[previous_target]} and {self.classes[target]}"
                )
            self.samples.append((sample[0], target, source_clip_id))

    def __len__(self):
        return len(self.base_dataset)

    def __getitem__(self, index):
        image, target = self.base_dataset[index]
        return image, target, self.samples[index][2]

    @property
    def clip_ids(self):
        return sorted(self.clip_targets)

    @property
    def clip_counts_by_label(self):
        counts = {label: 0 for label in self.classes}
        for target in self.clip_targets.values():
            counts[self.classes[target]] += 1
        return counts


def validate_clip_datasets(train_dataset, validation_dataset):
    if train_dataset.classes != EXPECTED_LABELS:
        raise RuntimeError(f"Unexpected labels: {train_dataset.classes}")
    if validation_dataset.classes != EXPECTED_LABELS:
        raise RuntimeError(f"Unexpected validation labels: {validation_dataset.classes}")
    overlap = sorted(set(train_dataset.clip_ids) & set(validation_dataset.clip_ids))
    if overlap:
        raise RuntimeError(f"Source clips occur in both train and validation: {overlap}")
    for dataset in (train_dataset, validation_dataset):
        empty_labels = [label for label, count in dataset.clip_counts_by_label.items() if count == 0]
        if empty_labels:
            raise RuntimeError(f"{dataset.split_name} has no source clips for labels: {empty_labels}")
    return {
        "train": train_dataset.clip_counts_by_label,
        "validation": validation_dataset.clip_counts_by_label,
    }


def classification_metrics(targets, predictions, labels):
    if len(targets) != len(predictions):
        raise ValueError("Targets and predictions must have the same length")
    confusion = [[0 for _ in labels] for _ in labels]
    correct = 0
    for target, prediction in zip(targets, predictions):
        if not 0 <= target < len(labels) or not 0 <= prediction < len(labels):
            raise ValueError("Target and prediction indices must be within the label list")
        confusion[target][prediction] += 1
        correct += int(target == prediction)

    per_class = {}
    f1_scores = []
    for index, label in enumerate(labels):
        true_positive = confusion[index][index]
        false_positive = sum(confusion[other][index] for other in range(len(labels))) - true_positive
        false_negative = sum(confusion[index]) - true_positive
        precision = true_positive / (true_positive + false_positive) if true_positive + false_positive else 0.0
        recall = true_positive / (true_positive + false_negative) if true_positive + false_negative else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        per_class[label] = {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "support": sum(confusion[index]),
        }
        f1_scores.append(f1)

    return {
        "accuracy": correct / len(targets) if targets else 0.0,
        "macro_f1": sum(f1_scores) / len(f1_scores) if f1_scores else 0.0,
        "per_class": per_class,
        "confusion_matrix": confusion,
        "samples": len(targets),
    }


def aggregate_clip_metrics(clip_probabilities, clip_targets, labels, clip_frame_predictions=None):
    if not clip_probabilities:
        raise ValueError("Cannot aggregate an empty validation set")
    clip_frame_predictions = clip_frame_predictions or {}
    targets = []
    predictions = []
    details = []
    for source_clip_id in sorted(clip_probabilities):
        rows = clip_probabilities[source_clip_id]
        if not rows:
            raise ValueError(f"Source clip has no frame probabilities: {source_clip_id}")
        if any(len(row) != len(labels) for row in rows):
            raise ValueError(f"Unexpected probability width for source clip: {source_clip_id}")
        if source_clip_id not in clip_targets:
            raise ValueError(f"Missing target for source clip: {source_clip_id}")
        target = clip_targets[source_clip_id]
        if not 0 <= target < len(labels):
            raise ValueError(f"Invalid target for source clip: {source_clip_id}")
        mean_probabilities = [
            sum(float(row[index]) for row in rows) / len(rows)
            for index in range(len(labels))
        ]
        prediction = max(range(len(labels)), key=lambda index: mean_probabilities[index])
        frame_predictions = clip_frame_predictions.get(source_clip_id, [])
        frame_agreement = (
            sum(int(frame_prediction == prediction) for frame_prediction in frame_predictions) / len(frame_predictions)
            if frame_predictions
            else None
        )
        targets.append(target)
        predictions.append(prediction)
        details.append({
            "sourceClipId": source_clip_id,
            "target": labels[target],
            "prediction": labels[prediction],
            "confidence": mean_probabilities[prediction],
            "frameAgreement": frame_agreement,
            "frames": len(rows),
            "probabilities": {
                label: mean_probabilities[index]
                for index, label in enumerate(labels)
            },
        })

    metrics = classification_metrics(targets, predictions, labels)
    metrics["clips"] = details
    return metrics


def evaluate(model, loader, device, labels):
    import torch

    model.eval()
    frame_targets = []
    frame_predictions = []
    clip_probabilities = {}
    clip_targets = {}
    clip_frame_predictions = {}
    with torch.inference_mode():
        for images, targets, clip_ids in loader:
            images = images.to(device)
            targets = targets.to(device)
            probabilities = torch.softmax(model(images), dim=1)
            predictions = probabilities.argmax(dim=1)
            target_values = targets.tolist()
            prediction_values = predictions.tolist()
            probability_values = probabilities.tolist()
            frame_targets.extend(target_values)
            frame_predictions.extend(prediction_values)
            for source_clip_id, target, prediction, row in zip(
                clip_ids, target_values, prediction_values, probability_values
            ):
                previous_target = clip_targets.setdefault(source_clip_id, target)
                if previous_target != target:
                    raise RuntimeError(f"Source clip has conflicting validation targets: {source_clip_id}")
                clip_probabilities.setdefault(source_clip_id, []).append(row)
                clip_frame_predictions.setdefault(source_clip_id, []).append(prediction)

    return {
        "frame": classification_metrics(frame_targets, frame_predictions, labels),
        "clip": aggregate_clip_metrics(
            clip_probabilities,
            clip_targets,
            labels,
            clip_frame_predictions,
        ),
    }


def training_method(args):
    if args.freeze_backbone:
        return "linear_probe"
    if args.partial_finetune:
        return "partial_finetune"
    return "full_finetune"


def configure_model(model, args):
    from torch import nn

    for parameter in model.parameters():
        parameter.requires_grad = False

    method = training_method(args)
    if method == "linear_probe":
        for parameter in model.fc.parameters():
            parameter.requires_grad = True
    elif method == "partial_finetune":
        for parameter in model.fc.parameters():
            parameter.requires_grad = True
        layer_order = ["layer1", "layer2", "layer3", "layer4"]
        start = layer_order.index(args.unfreeze_from)
        for layer_name in layer_order[start:]:
            for parameter in getattr(model, layer_name).parameters():
                parameter.requires_grad = True
    else:
        for parameter in model.parameters():
            parameter.requires_grad = True

    freeze_batchnorm = args.freeze_backbone or args.freeze_batchnorm
    if freeze_batchnorm:
        for module in model.modules():
            if isinstance(module, nn.modules.batchnorm._BatchNorm):
                module.requires_grad_(False)
    return freeze_batchnorm


def set_frozen_batchnorm_eval(model, freeze_batchnorm):
    if not freeze_batchnorm:
        return
    from torch import nn

    for module in model.modules():
        if isinstance(module, nn.modules.batchnorm._BatchNorm):
            module.eval()


def build_optimizer(model, args):
    import torch

    head_parameters = list(model.fc.parameters())
    head_parameter_ids = {id(parameter) for parameter in head_parameters}
    backbone_parameters = [
        parameter for parameter in model.parameters()
        if parameter.requires_grad and id(parameter) not in head_parameter_ids
    ]
    head_parameters = [parameter for parameter in head_parameters if parameter.requires_grad]
    classifier_lr = args.classifier_lr if args.classifier_lr is not None else args.lr
    backbone_lr = args.backbone_lr if args.backbone_lr is not None else args.lr
    parameter_groups = []
    if backbone_parameters:
        parameter_groups.append({"params": backbone_parameters, "lr": backbone_lr, "name": "backbone"})
    if head_parameters:
        parameter_groups.append({"params": head_parameters, "lr": classifier_lr, "name": "classifier"})
    optimizer = torch.optim.AdamW(parameter_groups, lr=args.lr, weight_decay=0.0001)
    return optimizer, {"backbone": backbone_lr, "classifier": classifier_lr}


def select_device(requested):
    import torch

    if requested == "cpu":
        return torch.device("cpu")
    if requested == "cuda":
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA was requested but is unavailable")
        return torch.device("cuda")
    if requested == "mps":
        if not torch.backends.mps.is_available():
            raise RuntimeError("MPS was requested but is unavailable")
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    if torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def main():
    args = parse_args()
    import torch
    from torch import nn
    from torch.utils.data import DataLoader
    from torchvision import datasets, transforms

    random.seed(args.seed)
    torch.manual_seed(args.seed)
    torch.set_num_threads(args.torch_threads)
    device = select_device(args.device)
    data_root = prepare_data_root(args.data_zip, args.data_root)
    output_dir = Path(args.output_dir)
    model_dir = output_dir / "model"
    model_dir.mkdir(parents=True, exist_ok=True)

    train_transform = transforms.Compose([
        transforms.RandomResizedCrop(IMAGE_SIZE, scale=(0.8, 1.0)),
        transforms.ColorJitter(brightness=0.1, contrast=0.1, saturation=0.1),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])
    validation_transform = transforms.Compose([
        transforms.Resize(256),
        transforms.CenterCrop(IMAGE_SIZE),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])

    train_base = datasets.ImageFolder(data_root / "train", transform=train_transform)
    validation_base = datasets.ImageFolder(data_root / "validation", transform=validation_transform)
    train_dataset = ClipGroupedDataset(train_base, "train")
    validation_dataset = ClipGroupedDataset(validation_base, "validation")
    clip_counts = validate_clip_datasets(train_dataset, validation_dataset)

    generator = torch.Generator().manual_seed(args.seed)
    train_loader = DataLoader(
        train_dataset,
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=args.num_workers,
        generator=generator,
        pin_memory=device.type == "cuda",
    )
    validation_loader = DataLoader(
        validation_dataset,
        batch_size=args.batch_size,
        shuffle=False,
        num_workers=args.num_workers,
        pin_memory=device.type == "cuda",
    )
    weights_path = Path(__file__).with_name("resnet18-f37072fd.pth")
    model = build_model(weights_path).to(device)
    freeze_batchnorm = configure_model(model, args)
    optimizer, learning_rates = build_optimizer(model, args)
    loss_function = nn.CrossEntropyLoss(label_smoothing=args.label_smoothing)
    method = training_method(args)

    print(json.dumps({
        "device": str(device),
        "torch_version": torch.__version__,
        "torch_threads": args.torch_threads,
        "num_workers": args.num_workers,
        "train_images": len(train_dataset),
        "validation_images": len(validation_dataset),
        "train_clips": len(train_dataset.clip_ids),
        "validation_clips": len(validation_dataset.clip_ids),
        "clip_counts": clip_counts,
        "labels": train_dataset.classes,
        "epochs": args.epochs,
        "batch_size": args.batch_size,
        "learning_rates": learning_rates,
        "training_method": method,
        "freeze_batchnorm": freeze_batchnorm,
        "checkpoint_selection": "validation clip macro-F1",
        "clip_aggregation": "mean softmax probability",
    }), flush=True)

    best_score = (-1.0, -1.0, -1.0)
    best_primary_f1 = -1.0
    best_metrics = None
    history = []
    epochs_without_improvement = 0
    early_stopped = False
    for epoch in range(1, args.epochs + 1):
        model.train()
        set_frozen_batchnorm_eval(model, freeze_batchnorm)
        running_loss = 0.0
        seen = 0
        for images, targets, _clip_ids in train_loader:
            images = images.to(device)
            targets = targets.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = loss_function(model(images), targets)
            loss.backward()
            optimizer.step()
            running_loss += loss.item() * targets.numel()
            seen += targets.numel()

        metrics = evaluate(model, validation_loader, device, train_dataset.classes)
        epoch_record = {
            "epoch": epoch,
            "train_loss": running_loss / seen if seen else 0.0,
            "validation_accuracy": metrics["frame"]["accuracy"],
            "validation_macro_f1": metrics["frame"]["macro_f1"],
            "validation_clip_accuracy": metrics["clip"]["accuracy"],
            "validation_clip_macro_f1": metrics["clip"]["macro_f1"],
        }
        history.append(epoch_record)
        print(json.dumps(epoch_record), flush=True)

        primary_f1 = metrics["clip"]["macro_f1"]
        if primary_f1 > best_primary_f1 + args.min_delta:
            best_primary_f1 = primary_f1
            epochs_without_improvement = 0
        else:
            epochs_without_improvement += 1

        score = (
            primary_f1,
            metrics["clip"]["accuracy"],
            metrics["frame"]["macro_f1"],
        )
        if score > best_score:
            best_score = score
            best_metrics = {"best_epoch": epoch, **metrics}
            torch.save({
                "architecture": "resnet18",
                "state_dict": model.state_dict(),
                "labels": train_dataset.classes,
                "input_size": IMAGE_SIZE,
                "mean": MEAN,
                "std": STD,
                "training_method": method,
                "clip_aggregation": "mean_softmax_probability",
                "best_epoch": epoch,
                "validation_clip_accuracy": metrics["clip"]["accuracy"],
                "validation_clip_macro_f1": metrics["clip"]["macro_f1"],
            }, model_dir / "resnet18.pt")

        if args.patience and epochs_without_improvement >= args.patience:
            early_stopped = True
            print(json.dumps({
                "early_stopped": True,
                "epoch": epoch,
                "patience": args.patience,
                "min_delta": args.min_delta,
            }), flush=True)
            break

    if best_metrics is None:
        raise RuntimeError("Training did not produce a model")
    shutil.copyfile(Path(__file__).with_name("inference.py"), model_dir / "inference.py")
    shutil.copyfile(Path(__file__).with_name("customize_service.py"), model_dir / "customize_service.py")
    shutil.copyfile(Path(__file__).with_name("config.json"), model_dir / "config.json")
    report = {
        "dataset": "SmartPress source-clip-grouped image-classification corpus",
        "dataset_archive": str(Path(args.data_zip)),
        "data_root": str(data_root),
        "weights_source": str(Path(__file__).with_name("resnet18-f37072fd.pth")),
        "runtime": {
            "python": __import__("sys").version.split()[0],
            "torch": torch.__version__,
            "device": str(device),
            "torch_threads": args.torch_threads,
            "num_workers": args.num_workers,
        },
        "split": "source-clip-level; development corpus, not final unseen-test evidence",
        "train_images": len(train_dataset),
        "validation_images": len(validation_dataset),
        "train_clips": len(train_dataset.clip_ids),
        "validation_clips": len(validation_dataset.clip_ids),
        "clip_counts": clip_counts,
        "labels": train_dataset.classes,
        "training": {
            "method": method,
            "epochs_requested": args.epochs,
            "epochs_completed": len(history),
            "early_stopped": early_stopped,
            "batch_size": args.batch_size,
            "learning_rates": learning_rates,
            "optimizer": "AdamW",
            "weight_decay": 0.0001,
            "label_smoothing": args.label_smoothing,
            "patience": args.patience,
            "min_delta": args.min_delta,
            "freeze_backbone": args.freeze_backbone,
            "partial_finetune": args.partial_finetune,
            "unfreeze_from": args.unfreeze_from if args.partial_finetune else None,
            "freeze_batchnorm": freeze_batchnorm,
            "checkpoint_selection": "validation clip macro-F1, then clip accuracy, then frame macro-F1",
            "clip_aggregation": "mean softmax probability",
            "seed": args.seed,
            "device": str(device),
            "num_workers": args.num_workers,
            "torch_threads": args.torch_threads,
        },
        "best": best_metrics,
        "history": history,
    }
    (output_dir / "metrics.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({
        "saved_model": str(model_dir / "resnet18.pt"),
        "best_epoch": best_metrics["best_epoch"],
        "best_clip_accuracy": best_metrics["clip"]["accuracy"],
        "best_clip_macro_f1": best_metrics["clip"]["macro_f1"],
    }), flush=True)


if __name__ == "__main__":
    main()
