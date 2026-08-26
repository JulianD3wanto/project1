"""OpenCV fatigue detector for CAM-004 operator cabin video.

Uses Haar face + eye cascades. The detector is conservative:
- fatigue_alert is emitted only after repeated closed-eye/no-eye observations
- face_not_visible is kept separate from fatigue (rear/side camera angles are not
  treated as proof of drowsiness)
This is a demonstrator; production use requires a calibrated face/eye or
landmark model validated for the actual cabin camera angle.
"""
import json
import sys
from pathlib import Path
import cv2


def analyze(video_path, output_path):
    face_xml = cv2.data.haarcascades + 'haarcascade_frontalface_default.xml'
    eye_xml = cv2.data.haarcascades + 'haarcascade_eye_tree_eyeglasses.xml'
    face_cascade = cv2.CascadeClassifier(face_xml)
    eye_cascade = cv2.CascadeClassifier(eye_xml)
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f'Cannot open {video_path}')
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    events = []
    closed_streak = 0
    visible_streak = 0
    last_alert = -999.0
    alert_cooldown = 30.0
    sample_every = max(1, int(fps))
    idx = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if idx % sample_every:
            idx += 1
            continue
        ts = idx / fps
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        gray = cv2.equalizeHist(gray)
        faces = face_cascade.detectMultiScale(gray, 1.1, 5, minSize=(45, 45))
        status = 'face_not_visible'
        eye_count = 0
        confidence = 0.0
        if len(faces):
            # Largest face is the operator candidate.
            x, y, w, h = max(faces, key=lambda f: f[2] * f[3])
            roi = gray[y:y + h, x:x + w]
            eyes = eye_cascade.detectMultiScale(roi, 1.08, 4, minSize=(10, 10))
            eye_count = len(eyes)
            visible_streak += 1
            closed_streak = closed_streak + 1 if eye_count == 0 else 0
            status = 'eyes_closed' if eye_count == 0 else 'alert'
            confidence = min(0.99, 0.55 + (visible_streak / 20) * 0.35)
        else:
            visible_streak = 0
            # Never interpret a rear/side view as fatigue.
            closed_streak = 0

        if closed_streak >= 4 and ts - last_alert >= alert_cooldown:
            event = {
                'time': round(ts, 1), 'cameraId': 'CAM-004',
                'type': 'fatigue_alert', 'status': 'fatigue_alert',
                'label': 'Possible operator fatigue',
                'confidence': round(max(confidence, 0.65), 2),
                'eye_count': eye_count,
                'note': 'Eyes not detected across consecutive visible-face samples'
            }
            events.append(event)
            last_alert = ts
            closed_streak = 0

        idx += 1
        if idx % (int(fps) * 60) == 0:
            print(f'  {idx}/{total} ({ts:.0f}s), events={len(events)}', flush=True)

    cap.release()
    result = {
        'algorithm': 'opencv-haar-face-eye', 'cameraId': 'CAM-004',
        'video': video_path, 'fps': fps, 'duration': round(total / fps, 1),
        'events': events, 'total_events': len(events),
        'limitations': 'Rear/side views without visible face are not classified as fatigue.'
    }
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    Path(output_path).write_text(json.dumps(result, indent=1))
    print(f'Done: {len(events)} fatigue events -> {output_path}', flush=True)


if __name__ == '__main__':
    analyze(sys.argv[1] if len(sys.argv) > 1 else '../frontend/videos/kabindepan.mp4', sys.argv[2] if len(sys.argv) > 2 else 'models/fatigue-cam4.json')
