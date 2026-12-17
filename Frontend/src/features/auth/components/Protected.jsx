import React from 'react'
import {Navigate} from 'react-router-dom'
import {useSelector} from 'react-redux'

const Protected = ({children, allowGuest = false}) => {

    const user = useSelector((state) => state.auth.user)
    const loading = useSelector((state) => state.auth.loading)

    if(loading){
        return null // the loading screen from index.html is still up
    }

    if(!user && !allowGuest){
        return <Navigate to="/login" />
    }

  return children
}

export default Protected
