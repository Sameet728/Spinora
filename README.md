# SPINORA — Setup & Deployment Guide

## What's Included

| Page | Features |
|------|----------|
| **Login** | Teacher-only auth via Firebase Email/Password |
| **Dashboard** | Real-time stats, progress bar, recent enrollments |
| **Student Registry** | Add/import/delete students (single + bulk), CSV/Excel drag & drop |
| **Topic Inventory** | Add topics (max 400 chars), bulk add 40 samples, drag & drop file import, single/bulk delete |
| **Spin Wheel** | Animated canvas wheel, only unassigned students spin, result popup, saves assignment on OK |
| **Evaluation** | Custom marking scheme (add/edit criteria), per-student marks, PDF + CSV export, reset |
| **History / Assignment Logs** | Full log table, click row to see full topic, PDF download, reset all assignments |

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure Firebase
Create a `.env` file in the project root:
```env
REACT_APP_FIREBASE_API_KEY=your_key
REACT_APP_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
REACT_APP_FIREBASE_PROJECT_ID=your_project_id
REACT_APP_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
REACT_APP_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
REACT_APP_FIREBASE_APP_ID=your_app_id
```
> Your `.env` is already pre-filled with your project credentials from the image you shared.

### 3. Start development server
```bash
npm start
```

### 4. Deploy to Firebase Hosting
```bash
npm run build
firebase deploy
```

---

## Firebase Setup Checklist

### Authentication
1. Go to Firebase Console → **Authentication** → **Sign-in method**
2. Enable **Email/Password**
3. Go to **Users** → **Add user** → Enter your teacher email & password

### Firestore Database
1. Go to **Firestore Database** → **Create database** (Start in production mode)
2. **Rules** tab → paste:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```
3. Publish rules

### Firestore Collections (auto-created on use)
| Collection | Purpose |
|------------|---------|
| `students` | Student records (name, prn, assignedTopic) |
| `topics` | Topic pool (text, assigned flag) |
| `assignments` | Assignment history log |
| `evaluations` | Per-student marks |
| `settings` | Marking scheme config |

---

## Import CSV Format

For **Student Import**, your CSV/Excel should have:
```
Name,PRN
Rahul Sharma,2021CS001
Priya Patel,2021CS002
```

For **Topic Import**, just one column of topic statements (one per row).

---

## Features Detail

### 🎡 Spin Wheel
- Only students **without** an assigned topic appear on the wheel
- Only topics **not yet assigned** are in the draw pool
- After spin, a full-detail popup appears — student confirms with **OK**
- On OK: student gets marked assigned, topic is removed from pool, entry saved to Assignment Logs

### 📊 Evaluation
- Default scheme: Implementation (10) | Presentation (10) | Viva (5)
- Click **Edit Scheme** to add/remove/rename criteria with custom max marks
- Marks auto-save to Firestore on input
- PDF exports a formatted table with all students and scores
- **Reset** clears all marks (useful after exam is done)

### 📜 History
- Click any row to see the full topic statement in a popup
- **Download PDF** — offline-friendly report
- **Reset All Assignments** — wipes history, unassigns all students, makes all topics available again

---

## Tech Stack
- **React 18** (Create React App)
- **Firebase 10** (Auth + Firestore)
- **react-router-dom v6** — routing
- **react-dropzone** — drag & drop file upload
- **xlsx (SheetJS)** — CSV/Excel parsing
- **jsPDF + jspdf-autotable** — PDF generation
- **react-hot-toast** — notification toasts

---

## Deployment

```bash
# Install Firebase CLI if not done
npm install -g firebase-tools

# Login
firebase login

# Initialize (if first time)
firebase init

# Build & Deploy
npm run build
firebase deploy --only hosting
```

Your `firebase.json` is already configured correctly with SPA rewrites.
