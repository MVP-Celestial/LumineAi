import axios from 'axios'
import { API_URL } from '../../../app/config'

const api = axios.create({
    baseURL: API_URL,
    withCredentials: true, // Include cookies in requests
})

export async function register({name, email, username, password}) {

    const response = await api.post('/auth/register', { name, email, username, password })
    return response.data
}

export async function login({email, password}) {
    const response = await api.post('/auth/login', {email, password})
    return response.data
}

export async function forgotPassword(email) {
    const response = await api.post('/auth/forgot-password', { email })
    return response.data
}

export async function resetPassword({ token, password }) {
    const response = await api.post('/auth/reset-password', { token, password })
    return response.data
}

export async function resendVerification(email) {
    const response = await api.post('/auth/resend-verification', { email })
    return response.data
}

export async function getMe() {

    const response = await api.get('/auth/get-me')
    return response.data
}

export async function logout() {
    const response = await api.post('/auth/logout')
    return response.data
}

//auth.api.js is the service layer that handles API calls related to authentication. It uses axios to make HTTP requests to the backend server. The functions register, login, and getMe are exported for use in other parts of the frontend application, allowing components to interact with the authentication endpoints of the backend
