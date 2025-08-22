import { BrowserRouter, Routes, Route, Link, NavLink } from 'react-router-dom'
import './App.css'
import CreatePoll from './pages/CreatePoll.jsx'
import PollPage from './pages/PollPage.jsx'

function App() {
  return (
    <BrowserRouter>
      <div className="max-w-3xl mx-auto px-4 py-6">
        <header className="flex items-center justify-between">
          <Link to="/" className="text-xl font-bold text-brand-600">QuickPoll</Link>
          <nav className="text-sm">
            <NavLink to="/" className={({isActive}) => `${isActive ? 'text-white' : 'text-neutral-400'} hover:text-white`}>Create</NavLink>
          </nav>
        </header>
        <main className="mt-6">
          <Routes>
            <Route path="/" element={<CreatePoll />} />
            <Route path="/poll/:id" element={<PollPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}

export default App
