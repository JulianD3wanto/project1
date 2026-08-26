"""
Train a custom YOLOv8 model for excavator cycle detection.

Usage:
    cd backend
    python train.py

Prerequisites:
    pip install ultralytics

Dataset structure (expected):
    backend/dataset/
    ├── images/
    │   ├── train/    (jpg files)
    │   └── val/      (jpg files)
    ├── labels/
    │   ├── train/    (txt files, YOLO format)
    │   └── val/      (txt files, YOLO format)
    └── classes.txt

After training, the best model is saved to:
    backend/models/excavator-cycle.pt
"""
import os
import sys
from pathlib import Path


def create_data_yaml():
    """Generate data.yaml for YOLO training."""
    root = Path(__file__).parent / 'dataset'
    classes = [line.strip() for line in (root / 'classes.txt').read_text().splitlines() if line.strip()]

    yaml_content = f"""path: {root}
train: images/train
val: images/val

nc: {len(classes)}
names: {classes}
"""
    yaml_path = root / 'data.yaml'
    yaml_path.write_text(yaml_content)
    print(f"Created {yaml_path}")
    return str(yaml_path)


def train(data_yaml: str):
    """Train YOLOv8n custom model."""
    try:
        from ultralytics import YOLO
    except ImportError:
        print("ERROR: ultralytics not installed. Run: pip install ultralytics")
        sys.exit(1)

    print("Loading YOLOv8n base model...")
    model = YOLO('yolov8n.pt')

    print(f"Training on dataset: {data_yaml}")
    print("This may take a few minutes depending on dataset size.\n")

    results = model.train(
        data=data_yaml,
        epochs=50,
        imgsz=640,
        batch=8,
        name='excavator-cycle',
        patience=10,
        save=True,
        verbose=True
    )

    # Find the best model
    runs_dir = Path('runs/detect/excavator-cycle')
    best_model = runs_dir / 'weights' / 'best.pt'

    if best_model.exists():
        models_dir = Path(__file__).parent / 'models'
        models_dir.mkdir(exist_ok=True)
        dest = models_dir / 'excavator-cycle.pt'
        import shutil
        shutil.copy(best_model, dest)
        print(f"\nBest model saved to: {dest}")
        print("You can now run cycle_detector.py or start the server.")
    else:
        print(f"\nWARNING: Best model not found at {best_model}")
        print(f"Check {runs_dir} for training results.")


if __name__ == '__main__':
    data_yaml = create_data_yaml()
    train(data_yaml)
