import axios from 'axios'

const api = axios.create({
  baseURL: '/api'
})

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  response => response,
  error => {
    if (error.response && error.response.status === 403 && error.response.data?.code === 'PASSWORD_CHANGE_REQUIRED') {
      localStorage.setItem('must_change_password', 'true')
      window.dispatchEvent(new Event('password-change-required'))
    }
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      localStorage.removeItem('must_change_password')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export const login = (data) => api.post('/auth/login', data)
export const register = (data) => api.post('/auth/register', data)
export const changePassword = (data) => api.post('/auth/change-password', data)
export const getCurrentUser = () => api.get('/auth/me')

export const getProjects = () => api.get('/projects')
export const getProject = (id) => api.get(`/projects/${id}`)
export const createProject = (data) => api.post('/projects', data)
export const updateProject = (id, data) => api.put(`/projects/${id}`, data)
export const bulkDeleteProjects = (projectIds) => api.post('/projects/bulk-delete', { project_ids: projectIds })

export const getTasks = (projectId) => api.get('/tasks', { params: { project_id: projectId } })
export const createTask = (data) => api.post('/tasks', data)
export const updateTask = (id, data) => api.put(`/tasks/${id}`, data)
export const deleteTask = (id) => api.delete(`/tasks/${id}`)

export const previewExcel = (file) => {
  const formData = new FormData()
  formData.append('file', file)
  return api.post('/import/preview', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
}

export const importExcel = (file) => {
  const formData = new FormData()
  formData.append('file', file)
  return api.post('/import/excel', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
}

export const compareProjects = (data) => api.post('/compare/projects', data)
export const compareVersions = (data) => api.post('/compare/versions', data)

export const saveCostCompositionRemarks = (projectId, version, remarks) => {
  return api.put(`/projects/${projectId}/versions/${version}/cost-composition-remarks`, { remarks })
}

export const saveResourceProjectRemark = (projectId, version, remark) => {
  return api.put(`/projects/${projectId}/versions/${version}/resource-project-remark`, { remark })
}

export const getUsers = () => api.get('/admin/users')
export const createUser = (data) => api.post('/admin/users', data)
export const updateUserRole = (id, role, key) => {
  const payload = { role }
  if (key) payload.key = key
  return api.put(`/admin/users/${id}/role`, payload)
}
export const resetUserPassword = (id) => api.post(`/admin/users/${id}/reset-password`)
export const deleteUser = (id) => api.delete(`/admin/users/${id}`)

export const getViewers = () => api.get('/viewer-scope/viewers')
export const getViewerProjects = (viewerId) => api.get(`/viewer-scope/viewers/${viewerId}/projects`)
export const saveViewerProjects = (viewerId, data) => api.put(`/viewer-scope/viewers/${viewerId}/projects`, data)

export const getPermissionUsers = (roles) => api.get('/user-scope/users', { params: roles ? { roles } : undefined })
export const getUserProjects = (userId) => api.get(`/user-scope/users/${userId}/projects`)
export const saveUserProjects = (userId, data) => api.put(`/user-scope/users/${userId}/projects`, data)

export const getRegionCostKwAverages = (locationsOrRegions, groupingScheme = 'geo') => {
  const list = Array.isArray(locationsOrRegions) ? locationsOrRegions : [locationsOrRegions]
  const first = list[0]
  const isRegions =
    first &&
    typeof first === 'object' &&
    (Object.prototype.hasOwnProperty.call(first, 'level1') || Object.prototype.hasOwnProperty.call(first, 'level2'))
  const payload = isRegions ? { regions: list } : { locations: list }
  return api.post('/stats/region-cost-kw-averages', { grouping_scheme: groupingScheme, ...payload })
}

export const exportProjectExcel = (projectId, data) => {
  return api.post(`/projects/${projectId}/export-excel`, data, {
    responseType: 'blob'
  })
}

export const exportCompareTableXlsx = (data) => {
  return api.post('/compare/export-table-xlsx', data, {
    responseType: 'blob'
  })
}

export default api
