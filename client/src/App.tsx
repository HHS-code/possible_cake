import { BrowserRouter, Routes, Route } from 'react-router-dom'
import LandingPage from './pages/LandingPage'
import PhotoPrepPage from './pages/PhotoPrepPage'
import NicknamePage from './pages/NicknamePage'
import CakeRoomPage from './pages/CakeRoomPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/prep" element={<PhotoPrepPage />} />
        <Route path="/nickname" element={<NicknamePage />} />
        <Route path="/room/:code" element={<CakeRoomPage />} />
      </Routes>
    </BrowserRouter>
  )
}
