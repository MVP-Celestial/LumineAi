import React from 'react'
import { RouterProvider } from 'react-router'
import { router } from './app.routes'
import { useAuth } from '../features/auth/hook/useAuth'
import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { endBoot } from '../features/shared/boot'

const App = () => {

  const auth = useAuth()
  const loading = useSelector((state) => state.auth.loading)

  useEffect(() => {
    auth.handleGetMe()
  }, [])

  // the loading screen (index.html) stays until we know who is here; the sign-in
  // and privacy pages don't need to wait for that
  useEffect(() => {
    if (!loading || ['/login', '/register', '/forgot-password', '/reset-password', '/privacy'].includes(window.location.pathname)) endBoot()
  }, [loading])

  return (
   <>

   <RouterProvider router={router} />
   
   </>    
  )
}

export default App
