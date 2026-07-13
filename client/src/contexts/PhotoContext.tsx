import { createContext, useState, useContext } from 'react'
import type { ReactNode } from 'react'

interface PhotoContextValue {
  photos: string[]
  addPhoto: (dataUrl: string) => void
}

const PhotoContext = createContext<PhotoContextValue>({
  photos: [],
  addPhoto: () => {},
})

export function PhotoProvider({ children }: { children: ReactNode }) {
  const [photos, setPhotos] = useState<string[]>([])

  function addPhoto(dataUrl: string): void {
    setPhotos(prev => [...prev, dataUrl])
  }

  return (
    <PhotoContext.Provider value={{ photos, addPhoto }}>
      {children}
    </PhotoContext.Provider>
  )
}

export function usePhotos(): PhotoContextValue {
  return useContext(PhotoContext)
}
