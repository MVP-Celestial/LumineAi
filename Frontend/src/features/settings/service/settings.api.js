import axios from 'axios'
import { API_URL } from '../../../app/config'

const api = axios.create({ baseURL: API_URL, withCredentials: true })

export const updateMe = (updates) => api.patch('/auth/me', updates).then((r) => r.data)
export const changePassword = (body) => api.post('/auth/change-password', body).then((r) => r.data)
export const deleteAccount = (confirm) => api.delete('/auth/me', { data: { confirm } }).then((r) => r.data)
export const exportData = () => api.get('/auth/export').then((r) => r.data)
export const deleteAllChats = () => api.delete('/chat/all').then((r) => r.data)
export const sendReport = (body) => api.post('/reports', body).then((r) => r.data)
