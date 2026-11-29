"""Evaluate a SmartPress ResNet18 checkpoint on source-clip holdout videos."""

import argparse
import hashlib
import importlib.util
import json
import math
import subprocess
from collections import defaultdict
from pathlib import Path


LABELS = [
    "city_motion",
    "crowd_motion",
    "high_motion",
    "low_light",
    "nature_detail",
    "portrait",
    "text_screen",
]
CATEGORY_LABELS = {
    "nature/detail": "nature_detail",
    "city/traffic": "city_motion",
    "people/talking-head": "portrait",
    "sports/high-motion": "high_motion",
    "night/low-light": "low_light",
    "water/crowds": "crowd_motion",
    "text/screens": "text_screen",
}


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--manifest", default="data/benchmark/holdout-manifest.json")
    parser.add_argument("--development-manifest", default="data/modelarts/dataset-v5-manifest.json")
    parser.add_argument("--output", required=True)
    parser.add_argument("--frames-per-clip", type=int, default=12)
    args = parser.parse_args()
    if args.frames_per_clip < 1:
        raise ValueError("--frames-per-clip must be positive")
    return args


def load_classifier(model_dir):
    inference_path = Path(model_dir) / "inference.py"
    spec = importlib.util.spec_from_file_location("smartpress_holdout_inference", inference_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.Classifier(model_dir)


def probe_duration(video_path):
    result = subprocess.run(
        [
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(video_path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    duration = float(result.stdout.strip())
    if not math.isfinite(duration) or duration <= 0:
        raise RuntimeError(f"Invalid video duration: {video_path}")
    return duration


def extract_frame(video_path, timestamp):
    result = subprocess.run(
        [
            "ffmpeg", "-v", "error", "-ss", f"{timestamp:.6f}", "-i", str(video_path),
            "-frames:v", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "-",
        ],
        check=True,
        capture_output=True,
    )
    if not result.stdout:
        raise RuntimeError(f"No frame decoded at {timestamp:.6f}s: {video_path}")
    return result.stdout


def aggregate_frame_probabilities(frame_rows, labels):
    return {
        label: sum(
            next(item["score"] for item in row["scores"] if item["label"] == label)
            for row in frame_rows
        ) / len(frame_rows)
        for label in labels
    }


def metrics(targets, predictions, labels):
    confusion = [[0 for _ in labels] for _ in labels]
    for target, prediction in zip(targets, predictions):
        confusion[labels.index(target)][labels.index(prediction)] += 1
    per_class = {}
    f1_scores = []
    for index, label in enumerate(labels):
        tp = confusion[index][index]
        fp = sum(row[index] for row in confusion) - tp
        fn = sum(confusion[index]) - tp
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        per_class[label] = {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "support": sum(confusion[index]),
        }
        f1_scores.append(f1)
    correct = sum(target == prediction for target, prediction in zip(targets, predictions))
    present_class_f1 = [
        per_class[label]["f1"] for label in labels if per_class[label]["support"] > 0
    ]
    return {
        "accuracy": correct / len(targets) if targets else 0.0,
        "macro_f1": sum(f1_scores) / len(f1_scores) if f1_scores else 0.0,
        "macro_f1_present_classes": (
            sum(present_class_f1) / len(present_class_f1) if present_class_f1 else 0.0
        ),
        "per_class": per_class,
        "confusion_matrix": confusion,
        "samples": len(targets),
    }


def main():
    args = parse_args()
    model_dir = Path(args.model_dir).resolve()
    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    classifier = load_classifier(model_dir)
    if classifier.labels != LABELS:
        raise RuntimeError(f"Unexpected model labels: {classifier.labels}")

    development_path = Path(args.development_manifest)
    train_manifest = json.loads(development_path.read_text(encoding="utf-8"))
    development_ids = {
        clip["sourceClipId"]
        for clip in (train_manifest["clips"] if isinstance(train_manifest, dict) else train_manifest)
    }
    overlap = sorted(development_ids & {clip["sourceClipId"] for clip in manifest})
    if overlap:
        raise RuntimeError(f"Holdout source clips overlap development data: {overlap}")

    predictions = []
    targets = []
    details = []
    for clip in manifest:
        video_path = Path(clip["input"])
        if not video_path.is_file():
            raise FileNotFoundError(video_path)
        digest = hashlib.sha256(video_path.read_bytes()).hexdigest()
        expected_digest = clip.get("outputSha256")
        if expected_digest and digest != expected_digest:
            raise RuntimeError(f"Holdout video hash mismatch: {video_path}")
        duration = probe_duration(video_path)
        frame_rows = []
        for frame_index in range(args.frames_per_clip):
            timestamp = duration * (frame_index + 0.5) / args.frames_per_clip
            frame_rows.append(classifier.predict(extract_frame(video_path, timestamp)))
        mean_probabilities = aggregate_frame_probabilities(frame_rows, classifier.labels)
        predicted_label = max(mean_probabilities, key=mean_probabilities.get)
        target_label = CATEGORY_LABELS[clip["category"]]
        targets.append(target_label)
        predictions.append(predicted_label)
        details.append({
            "sourceClipId": clip["sourceClipId"],
            "input": clip["input"],
            "inputSha256": digest,
            "category": clip["category"],
            "target": target_label,
            "prediction": predicted_label,
            "confidence": mean_probabilities[predicted_label],
            "frameAgreement": sum(
                row["predicted_label"] == predicted_label for row in frame_rows
            ) / len(frame_rows),
            "frames": len(frame_rows),
            "probabilities": mean_probabilities,
        })
        print(json.dumps({
            "sourceClipId": clip["sourceClipId"],
            "target": target_label,
            "prediction": predicted_label,
            "confidence": round(mean_probabilities[predicted_label], 6),
        }), flush=True)

    report = {
        "modelDir": str(model_dir),
        "modelSha256": hashlib.sha256((model_dir / "resnet18.pt").read_bytes()).hexdigest(),
        "manifest": str(Path(args.manifest).resolve()),
        "developmentManifest": str(development_path.resolve()),
        "framesPerClip": args.frames_per_clip,
        "frameSampling": "uniform midpoint over full clip duration",
        "clipAggregation": "mean softmax probability",
        "developmentClipOverlap": 0,
        "evidence": "local real-video inference; source-clip holdout excluded from v5 development split",
        "metrics": metrics(targets, predictions, LABELS),
        "clips": details,
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({
        "output": str(output),
        "accuracy": report["metrics"]["accuracy"],
        "macro_f1": report["metrics"]["macro_f1"],
        "macro_f1_present_classes": report["metrics"]["macro_f1_present_classes"],
        "samples": report["metrics"]["samples"],
    }), flush=True)


if __name__ == "__main__":
    main()
