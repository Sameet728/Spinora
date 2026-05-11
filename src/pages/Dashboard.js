import React, { useEffect, useState } from 'react';
import { db } from '../firebase/config';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [stats, setStats] = useState({ students: 0, topics: 0, assigned: 0, remaining: 0 });
  const [recentStudents, setRecentStudents] = useState([]);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!user) return;

    const unsubStudents = onSnapshot(query(collection(db, 'users', user.uid, 'students')), (snap) => {
      const students = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const assigned = students.filter(s => s.assignedTopic).length;
      setRecentStudents(students.slice(0, 5));
      setStats(prev => ({
        ...prev,
        students: students.length,
        assigned,
      }));
      setProgress(students.length > 0 ? Math.round((assigned / students.length) * 100) : 0);
    });

    const unsubTopics = onSnapshot(query(collection(db, 'users', user.uid, 'topics')), (snap) => {
      const topics = snap.docs.map(d => d.data());
      const available = topics.filter(t => !t.assigned).length;
      setStats(prev => ({
        ...prev,
        topics: topics.length,
        remaining: available,
      }));
    });

    return () => { unsubStudents(); unsubTopics(); };
  }, [user]);

  const statCards = [
    {
      label: 'Total Students',
      value: stats.students,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
          <circle cx="9" cy="7" r="4"/>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
      ),
      color: '#3b82f6',
      bg: 'rgba(59,130,246,0.12)',
    },
    {
      label: 'Total Topics',
      value: stats.topics,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
        </svg>
      ),
      color: '#8b5cf6',
      bg: 'rgba(139,92,246,0.12)',
    },
    {
      label: 'Assigned',
      value: stats.assigned,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20,6 9,17 4,12"/>
        </svg>
      ),
      color: '#10b981',
      bg: 'rgba(16,185,129,0.12)',
    },
    {
      label: 'Remaining',
      value: stats.remaining,
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/>
        </svg>
      ),
      color: '#f59e0b',
      bg: 'rgba(245,158,11,0.12)',
    },
  ];

  return (
    <div className="fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Teacher Dashboard</h1>
          <p className="page-subtitle">Real-time class analytics</p>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 24 }}>
        {statCards.map((card, i) => (
          <div key={i} className="stat-card" style={{ animationDelay: `${i * 0.05}s` }}>
            <div className="stat-icon" style={{ background: card.bg, color: card.color }}>
              {card.icon}
            </div>
            <div className="stat-label">{card.label}</div>
            <div className="stat-value">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 20 }}>
            Assignment Progress
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 52, fontWeight: 800, color: 'var(--purple-light)', marginBottom: 16 }}>
            {progress}%
          </div>
          <div className="progress-bar-track">
            <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
            <span style={{ fontSize: 12, color: 'var(--text3)' }}>
              Students assigned: {stats.assigned} / {stats.students}
            </span>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <button className="btn btn-primary btn-lg" style={{ justifyContent: 'center' }} onClick={() => navigate('/spin')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
              <polygon points="5,3 19,12 5,21 5,3"/>
            </svg>
            Start Spinning
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => navigate('/students')}>
              Manage Students
            </button>
            <button className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => navigate('/topics')}>
              Manage Topics
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}>
            <polyline points="12,8 12,12 14,14"/><path d="M3.05 11a9 9 0 1 1 .5 4m-.5 5v-5h5"/>
          </svg>
          Recent Enrollments
        </div>
        {recentStudents.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text3)', fontSize: 13, fontWeight: 500, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            No students enrolled yet
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recentStudents.map(s => (
              <div key={s.id} style={{
                display: 'flex', alignItems: 'center', gap: 14,
                padding: '12px 16px', background: 'var(--bg3)',
                borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)',
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%',
                  background: 'var(--purple-glow)',
                  border: '1px solid rgba(124,58,237,0.3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: 'var(--font-display)', fontWeight: 700,
                  color: 'var(--purple-light)', fontSize: 14,
                }}>
                  {s.name?.[0]?.toUpperCase() || '?'}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>PRN: {s.prn}</div>
                </div>
                {s.assignedTopic ? (
                  <span className="badge badge-green">Assigned</span>
                ) : (
                  <span className="badge badge-amber">Pending</span>
                )}
              </div>
            ))}
          </div>
        )}
        <button
          className="btn btn-ghost"
          style={{ width: '100%', justifyContent: 'center', marginTop: 16, fontSize: 13, color: 'var(--purple-light)' }}
          onClick={() => navigate('/students')}
        >
          View All Students →
        </button>
      </div>
    </div>
  );
}
