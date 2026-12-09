import api from './client.js';

export const verify = {
  send: (data) => api.post('/api/verify/send', data),
  check: (data) => api.post('/api/verify/check', data),
};

export const settings = {
  smtp: () => api.get('/api/settings/smtp'),
  saveSmtp: (data) => api.put('/api/settings/smtp', data),
  testSmtp: (data) => api.post('/api/settings/smtp/test', data),
  ticketAutoReply: () => api.get('/api/settings/ticket-auto-reply'),
  saveTicketAutoReply: (data) => api.put('/api/settings/ticket-auto-reply', data),
};

export const auth = {
  register: (data) => api.post('/api/auth/register', data),
  login: (data) => api.post('/api/auth/login', data),
  loginByCode: (data) => api.post('/api/auth/login-by-code', data),
  me: () => api.get('/api/auth/me'),
  changePassword: (data) => api.put('/api/auth/password', data),
  resetPassword: (data) => api.post('/api/auth/reset-password', data),
  updateProfile: (data) => api.put('/api/auth/profile', data),
  unregSettingSendCode: (captchaToken) => api.post('/api/auth/unregister-setting/send-code', { captchaToken }),
};

export const upload = {
  cover: (formData) => api.post('/api/upload/cover', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  avatar: (formData) => api.post('/api/upload/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  medal: (formData) => api.post('/api/upload/medal', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

export const tournaments = {
  list: (status) => api.get('/api/tournaments', { params: { status } }),
  get: (id) => api.get(`/api/tournaments/${id}`),
  create: (data) => api.post('/api/tournaments', data),
  update: (id, data) => api.put(`/api/tournaments/${id}`, data),
  remove: (id) => api.delete(`/api/tournaments/${id}`),
  toggleVisibility: (id, visibility) => api.patch(`/api/tournaments/${id}/visibility`, { visibility }),
};

export const rounds = {
  list: (tournamentId) => api.get('/api/rounds', { params: { tournament_id: tournamentId } }),
  get: (id) => api.get(`/api/rounds/${id}`),
  create: (data) => api.post('/api/rounds', data),
  update: (id, data) => api.put(`/api/rounds/${id}`, data),
  remove: (id) => api.delete(`/api/rounds/${id}`),
  setManualStatus: (id, manual_status) => api.patch(`/api/rounds/${id}/manual-status`, { manual_status }),
  songs: (roundId) => api.get(`/api/rounds/${roundId}/songs`),
  songsAdmin: (roundId) => api.get(`/api/rounds/${roundId}/songs/admin`),
  setSongPublish: (roundId, song_publish_status, song_publish_at) => api.patch(`/api/rounds/${roundId}/song-publish`, { song_publish_status, song_publish_at }),
  addSong: (roundId, data) => api.post(`/api/rounds/${roundId}/songs`, data),
  updateSong: (roundId, songId, data) => api.put(`/api/rounds/${roundId}/songs/${songId}`, data),
  removeSong: (roundId, songId) => api.delete(`/api/rounds/${roundId}/songs/${songId}`),
};

export const submissions = {
  upload: (formData, onProgress) => api.post('/api/submissions/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
    },
  }),
  my: () => api.get('/api/submissions/my'),
  byRound: (roundId) => api.get(`/api/submissions/round/${roundId}`),
  get: (id) => api.get(`/api/submissions/${id}`),
};

export const registrations = {
  register: (tournamentId) => api.post('/api/registrations/register', { tournament_id: tournamentId }),
  unregister: (tournamentId, verify_code) => api.post('/api/registrations/unregister', { tournament_id: tournamentId, verify_code }),
  unregisterSendCode: (captchaToken) => api.post('/api/registrations/unregister/send-code', { captchaToken }),
  check: (tournamentId) => api.get('/api/registrations/check', { params: { tournament_id: tournamentId } }),
  my: () => api.get('/api/registrations/my'),
  lookup: (playerNumber) => api.get(`/api/registrations/lookup/${playerNumber}`),
  // admin
  adminList: (params) => api.get('/api/registrations/admin', { params }),
  userRegistrations: (userId) => api.get(`/api/registrations/user/${userId}`),
  adminAdd: (data) => api.post('/api/registrations/admin/add', data),
  adminRemove: (id) => api.delete(`/api/registrations/admin/${id}`),
};

export const links = {
  list: () => api.get('/api/links'),
  adminList: () => api.get('/api/links/admin'),
  create: (data) => api.post('/api/links', data),
  update: (id, data) => api.put(`/api/links/${id}`, data),
  remove: (id) => api.delete(`/api/links/${id}`),
};

export const tickets = {
  create: (data) => api.post('/api/tickets', data),
  my: () => api.get('/api/tickets/my'),
  get: (id) => api.get(`/api/tickets/${id}`),
  sendMessage: (id, content) => api.post(`/api/tickets/${id}/messages`, { content }),
  close: (id) => api.put(`/api/tickets/${id}/close`),
  adminList: (params) => api.get('/api/tickets/admin/list', { params }),
  adminGet: (id) => api.get(`/api/tickets/admin/${id}`),
  adminSendMessage: (id, data) => api.post(`/api/tickets/admin/${id}/messages`, data),
  adminClose: (id) => api.put(`/api/tickets/admin/${id}/close`),
  resolve: (id) => api.put(`/api/tickets/admin/${id}/resolve`),
  sendResetCode: (captchaToken) => api.post('/api/tickets/admin/send-reset-code', { captchaToken }),
  reset: (verify_code) => api.post('/api/tickets/admin/reset', { verify_code }),
};

export const admin = {
  users: (params) => api.get('/api/admin/users', { params }),
  updateRole: (id, data) => api.put(`/api/admin/users/${id}/role`, data),
  editUser: (id, data) => api.put(`/api/admin/users/${id}`, data),
  ban: (id) => api.post(`/api/admin/users/${id}/ban`),
  unban: (id) => api.post(`/api/admin/users/${id}/unban`),
  tournamentsWithPending: () => api.get('/api/admin/tournaments-with-pending'),
  pendingCount: () => api.get('/api/admin/submissions/pending-count'),
  submissions: (params) => api.get('/api/admin/submissions', { params }),
  review: (id, data) => api.put(`/api/admin/submissions/${id}/review`, data),
  nextPending: (id) => api.get(`/api/admin/submissions/${id}/next-pending`),
  tickets: (params) => api.get('/api/admin/tickets', { params }),
  ticketDetail: (id) => api.get(`/api/admin/tickets/${id}`),
  ticketReply: (id, data) => api.post(`/api/admin/tickets/${id}/reply`, data),
  ticketClose: (id) => api.post(`/api/admin/tickets/${id}/close`),
  resetTickets: (data) => api.post('/api/tickets/admin/reset', data),
  sendResetCode: (captchaToken) => api.post('/api/tickets/admin/send-reset-code', { captchaToken }),
  dashboard: () => api.get('/api/admin/dashboard'),
  messages: (params) => api.get('/api/admin/messages', { params }),
  sendMessage: (data) => api.post('/api/admin/messages', data),
  messageRecipients: (q) => api.get('/api/admin/messages/recipients', { params: { q } }),
  deleteUser: (id) => api.delete(`/api/admin/users/${id}`),
  batchDelete: (data) => api.post('/api/admin/users/batch/delete', data),
};

export const stats = {
  overview: () => api.get('/api/stats/overview'),
  roundParticipation: () => api.get('/api/stats/round-participation'),
  tournaments: () => api.get('/api/stats/tournaments'),
  rounds: (tournamentId) => api.get(`/api/stats/rounds/${tournamentId}`),
  rankings: (roundId) => api.get(`/api/stats/rankings/${roundId}`),
  updateScore: (submissionId, total, scores) => api.put(`/api/stats/submissions/${submissionId}/score`, { admin_verified_score: total, verified_song_scores: scores }),
  cancelSubmission: (submissionId) => api.put(`/api/stats/submissions/${submissionId}/cancel`),
  restoreSubmission: (submissionId) => api.put(`/api/stats/submissions/${submissionId}/restore`),
  userSubmissions: (userId) => api.get(`/api/stats/submissions/user/${userId}`),
  settle: (roundId) => api.post(`/api/stats/settle/${roundId}`),
  promotion: (roundId, userId) => api.get(`/api/stats/promotion/${roundId}/${userId}`),
  // Public stats (no admin needed)
  publicTournaments: () => api.get('/api/stats/public/tournaments'),
  publicRounds: (tournamentId) => api.get(`/api/stats/public/rounds/${tournamentId}`),
  publicRankings: (roundId) => api.get(`/api/stats/public/rankings/${roundId}`),
};

export const messages = {
  list: (params) => api.get('/api/messages', { params }),
  unreadCount: () => api.get('/api/messages/unread-count'),
  markRead: (id) => api.put(`/api/messages/${id}/read`),
  markAllRead: () => api.put('/api/messages/read-all'),
  delete: (id) => api.delete(`/api/messages/${id}`),
  deleteAllRead: () => api.delete('/api/messages/read-all'),
  claimAttachment: (id) => api.post(`/api/messages/${id}/claim-attachment`),
};

export const push = {
  register: (data) => api.post('/api/push/register', data),
  unregister: (data) => api.post('/api/push/unregister', data),
};

export const likes = {
  give: (targetId) => api.post('/api/likes', { target_id: targetId }),
  log: () => api.get('/api/likes/log'),
  user: (id) => api.get(`/api/likes/user/${id}`),
};

export const users = {
  list: (params) => api.get('/api/users', { params }),
};

export const medals = {
  mine: () => api.get('/api/medals'),
  byUser: (userId) => api.get('/api/medals', { params: { userId } }),
  claim: (id) => api.post(`/api/medals/${id}/claim`),
  // admin
  adminList: () => api.get('/api/medals/admin'),
  create: (data) => api.post('/api/medals/admin', data),
  update: (id, data) => api.put(`/api/medals/admin/${id}`, data),
  remove: (id) => api.delete(`/api/medals/admin/${id}`),
  owners: (id) => api.get(`/api/medals/admin/${id}/users`),
  grant: (id, userId) => api.post(`/api/medals/admin/${id}/grant`, { user_id: userId }),
  revoke: (id, userId) => api.delete(`/api/medals/admin/${id}/users/${userId}`),
};
