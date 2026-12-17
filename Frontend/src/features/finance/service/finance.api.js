import axios from 'axios'
import { API_URL } from '../../../app/config'

const api = axios.create({ baseURL: `${API_URL}/finance`, withCredentials: true })

export const getOverview = async (region) => (await api.get('/overview', { params: { region } })).data
export const getQuotes = async (symbols) =>
  symbols.length ? (await api.get('/quotes', { params: { symbols: symbols.join(',') } })).data : { quotes: [] }
export const searchSymbols = async (q) => (await api.get('/search', { params: { q } })).data
export const getSummary = async (region) => (await api.get('/summary', { params: { region } })).data
