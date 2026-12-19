import { Routes, Route, Link } from 'react-router-dom';

function Placeholder({ title }: { title: string }) {
  return <h2>{title}</h2>;
}

export default function App() {
  return (
    <div>
      <nav style={{ display: 'flex', gap: 12 }}>
        <Link to="/">Learner</Link>
        <Link to="/recruiter">Recruiter</Link>
        <Link to="/institution">Institution</Link>
        <Link to="/admin">Admin</Link>
      </nav>
      <Routes>
        <Route path="/" element={<Placeholder title="Learner dashboard" />} />
        <Route path="/recruiter" element={<Placeholder title="Recruiter dashboard" />} />
        <Route path="/institution" element={<Placeholder title="Institution dashboard" />} />
        <Route path="/admin" element={<Placeholder title="Admin / Fairness" />} />
        <Route path="/verify/:id" element={<Placeholder title="Verify credential" />} />
      </Routes>
    </div>
  );
}
