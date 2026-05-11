import React, { useState, useEffect, useRef } from 'react';
import { db } from '../firebase/config';
import { collection, onSnapshot, query, where, getDocs, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

const WHEEL_COLORS = [
  '#7c3aed', '#6d28d9', '#5b21b6', '#4c1d95', '#6366f1', '#4f46e5', '#4338ca', '#3730a3',
  '#8b5cf6', '#7c3aed', '#a78bfa', '#6d28d9',
];

function drawWheel(canvas, students, rotation) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const cx = W / 2, cy = W / 2, r = W / 2 - 4;
  ctx.clearRect(0, 0, W, W);

  if (students.length === 0) {
    ctx.fillStyle = '#1c1c28';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b6a8a';
    ctx.font = 'bold 16px Syne, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No Students', cx, cy);
    return;
  }

  const arc = (Math.PI * 2) / students.length;

  students.forEach((s, i) => {
    const start = rotation + i * arc;
    const end = start + arc;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
    ctx.fill();
    ctx.strokeStyle = '#0a0a0f';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Label
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(start + arc / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `bold ${students.length > 20 ? 9 : students.length > 10 ? 11 : 13}px DM Sans, sans-serif`;
    ctx.fillText(s.name.length > 14 ? s.name.slice(0, 12) + '…' : s.name, r - 10, 4);
    ctx.restore();
  });

  // Center circle
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#0a0a0f';
  ctx.fill();
  ctx.strokeStyle = '#7c3aed';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function ResultPopup({ student, topic, onConfirm }) {
  return (
    <div className="result-popup">
      <div className="result-card">
        <span className="result-emoji">🎯</span>
        <div className="result-topic">{topic.text}</div>
        <div className="result-student">
          Assigned to <strong style={{ color: 'var(--purple-light)' }}>{student.name}</strong>
          <span style={{ color: 'var(--text3)', marginLeft: 8 }}>({student.prn})</span>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 24, lineHeight: 1.6 }}>
          Clicking <strong style={{ color: 'var(--text2)' }}>OK</strong> will permanently assign this topic to the student and save it to the records.
        </p>
        <button className="btn btn-primary btn-lg" style={{ width: '100%', justifyContent: 'center' }} onClick={onConfirm}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20,6 9,17 4,12" />
          </svg>
          OK — Confirm Assignment
        </button>
      </div>
    </div>
  );
}

export default function SpinWheel() {
  const [students, setStudents] = useState([]);
  const [topics, setTopics] = useState([]);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(null); // { student, topic }
  const canvasRef = useRef();
  const animRef = useRef();
  const rotRef = useRef(0);
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    const unsubS = onSnapshot(
      query(collection(db, 'users', user.uid, 'students'), where('assignedTopic', '==', null)),
      snap => setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    );
    const unsubT = onSnapshot(
      query(collection(db, 'users', user.uid, 'topics'), where('assigned', '==', false)),
      snap => setTopics(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    );
    return () => { unsubS(); unsubT(); };
  }, [user]);

  useEffect(() => {
    if (canvasRef.current) {
      drawWheel(canvasRef.current, students, rotRef.current);
    }
  }, [students, rotation]);

  const spin = () => {
    if (spinning) return;
    if (students.length === 0) { toast.error('No students without topics'); return; }
    if (topics.length === 0) { toast.error('No topics available in pool'); return; }

    setSpinning(true);
    const totalSpins = 5 + Math.random() * 5;
    const totalAngle = totalSpins * Math.PI * 2;
    const duration = 4000 + Math.random() * 1000;
    const startTime = performance.now();
    const startRot = rotRef.current;

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const currentAngle = startRot + totalAngle * eased;
      rotRef.current = currentAngle;
      drawWheel(canvasRef.current, students, currentAngle);

      if (progress < 1) {
        animRef.current = requestAnimationFrame(animate);
      } else {
        // Determine winner
        const arc = (Math.PI * 2) / students.length;
        const normalizedAngle = ((currentAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        // Pointer is at top (π * 1.5 from right), which corresponds to 3π/2
        const pointerAngle = Math.PI * 1.5;
        const adjustedAngle = ((pointerAngle - normalizedAngle) + Math.PI * 2) % (Math.PI * 2);
        const winnerIndex = Math.floor(adjustedAngle / arc) % students.length;
        const winner = students[winnerIndex >= 0 ? winnerIndex : 0];
        const topic = topics[Math.floor(Math.random() * topics.length)];
        setResult({ student: winner, topic });
        setSpinning(false);
      }
    };

    animRef.current = requestAnimationFrame(animate);
  };

  const confirmAssignment = async () => {
    if (!result) return;
    try {
      // Update student
      await updateDoc(doc(db, 'users', user.uid, 'students', result.student.id), {
        assignedTopic: result.topic.text,
        assignedTopicId: result.topic.id,
        assignedAt: serverTimestamp(),
      });
      // Mark topic assigned
      await updateDoc(doc(db, 'users', user.uid, 'topics', result.topic.id), { assigned: true });
      // Save to history
      await addDoc(collection(db, 'users', user.uid, 'assignments'), {
        studentId: result.student.id,
        studentName: result.student.name,
        prn: result.student.prn,
        topicText: result.topic.text,
        topicId: result.topic.id,
        assignedAt: serverTimestamp(),
      });
      toast.success(`Topic assigned to ${result.student.name}!`);
      setResult(null);
    } catch (err) {
      toast.error('Failed to save assignment');
    }
  };

  if (students.length === 0 && !spinning) {
    return (
      <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '70vh', textAlign: 'center' }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 60, height: 60, color: 'var(--text3)', marginBottom: 20 }}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 800, marginBottom: 12 }}>Registry is empty</h2>
        <p style={{ color: 'var(--text2)', marginBottom: 28, maxWidth: 400 }}>
          You need at least one student in your registry to start the assignment process.
        </p>
        <button className="btn btn-primary btn-lg" onClick={() => navigate('/students')}>
          ADD STUDENTS NOW
        </button>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Spin Wheel</h1>
          <p className="page-subtitle">Random topic assignment</p>
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '8px 16px', fontSize: 13, color: 'var(--text2)' }}>
            <span style={{ color: 'var(--purple-light)', fontWeight: 700 }}>{students.length}</span> students · <span style={{ color: 'var(--green)', fontWeight: 700 }}>{topics.length}</span> topics remaining
          </div>
        </div>
      </div>

      <div className="spin-wheel-container">
        <div className="wheel-wrapper">
          <div className="wheel-pointer" />
          <canvas ref={canvasRef} width={420} height={420} className="wheel-canvas" />
          <div className="wheel-center">
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--purple)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }}>
              <polygon points="5,3 19,12 5,21 5,3" />
            </svg>
          </div>
        </div>

        <button
          className="spin-btn"
          onClick={spin}
          disabled={spinning || students.length === 0 || topics.length === 0}
        >
          {spinning ? '🎰 Spinning...' : '▶ SPIN THE WHEEL'}
        </button>

        {students.length > 0 && (
          <div style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '16px 20px', width: '100%', maxWidth: 520 }}>
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 12 }}>
              Students on wheel ({students.length})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {students.map(s => (
                <span key={s.id} style={{
                  background: 'var(--bg3)', border: '1px solid var(--border)',
                  borderRadius: 99, padding: '4px 12px', fontSize: 12, fontWeight: 500,
                }}>
                  {s.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {result && (
        <ResultPopup
          student={result.student}
          topic={result.topic}
          onConfirm={confirmAssignment}
        />
      )}
    </div>
  );
}
