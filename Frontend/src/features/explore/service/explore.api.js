import axios from 'axios'
import { API_URL } from '../../../app/config'

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
})

export const getNewsCategories = async () => (await api.get('/news/categories')).data
export const getNews = async (category) => (await api.get('/news', { params: { category } })).data

export const listImages = async () => (await api.get('/images')).data
export const generateImage = async ({ prompt, aspect }) => (await api.post('/images', { prompt, aspect })).data
export const deleteImage = async (id) => (await api.delete(`/images/${id}`)).data

export const getLibrary = async () => (await api.get('/library')).data
