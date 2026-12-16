"""진짜 손 인식기로 인을 시험하기 2/3 — 찍은 장면을 미디어파이프 손 인식기(앱과 같은 모델 · 같은 문턱)에 흘려보낸다."""
import glob
import json
import os
import re
import shutil
import tempfile

import mediapipe as mp
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision

model = os.path.join(tempfile.gettempdir(), "hand_landmarker.task")  # 한글 경로의 모델은 못 여므로 복사해 씀
shutil.copy("models/hand_landmarker.task", model)
groups = {}
for f in sorted(glob.glob("tests/real/film/*.jpg")):
    groups.setdefault(re.sub(r"_\d{3}\.jpg$", "", os.path.basename(f)), []).append(f)
pts = lambda q: [{"x": round(p.x, 5), "y": round(p.y, 5), "z": round(p.z, 5)} for p in q]
out = {}
for k, seq in groups.items():
    det = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_path=model), num_hands=2, running_mode=vision.RunningMode.VIDEO,
        min_hand_detection_confidence=0.55, min_hand_presence_confidence=0.5, min_tracking_confidence=0.5))
    rows = []
    for i, f in enumerate(seq):
        with open(f, "rb") as fh:
            tmp = os.path.join(tempfile.gettempdir(), "frame.jpg")
            open(tmp, "wb").write(fh.read())
        r = det.detect_for_video(mp.Image.create_from_file(tmp), int(i * 1000 / 15) + 1)
        rows.append([{"n": pts(a), "w": pts(w), "side": h[0].category_name, "score": h[0].score}
                     for a, w, h in zip(r.hand_landmarks, r.hand_world_landmarks, r.handedness)])
    out[k] = rows
    det.close()
json.dump(out, open("tests/real/landmarks.json", "w"))
print("장면", len(out))
