import axios from 'axios'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
const allowedOrigin = new URL(API_BASE_URL).origin

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const requestUrl = new URL(config.url || '', API_BASE_URL)

  if (requestUrl.origin !== allowedOrigin) {
    return Promise.reject(new Error('Request blocked: unapproved API domain'))
  }

  const token = window.localStorage.getItem('spendwiseToken')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  config.baseURL = API_BASE_URL
  return config
})

export default api
