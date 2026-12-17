import axios from "axios";
import { API_URL } from '../../../app/config'


const api = axios.create({
  baseURL: `${API_URL}/chat`,
  withCredentials: true, // Include cookies in requests
});

export const getChats = async () => {
  const response = await api.get("/");
  return response.data;
};

export const sendMessage = async ({ signal, ...body }) => {
   const response = await api.post("/message", body, { signal });
   return response.data;
}

export const getMessages = async (chatId) => {
  const response = await api.get(`/chats/${chatId}/messages`);
  return response.data;
}

export const deleteChat = async (chatId) => {
  const response = await api.delete(`/delete/${chatId}`);
  return response.data;
}

export const updateChat = async (chatId, updates) => {
  const response = await api.patch(`/chats/${chatId}`, updates);
  return response.data;
}

export const setMessageFeedback = async (messageId, feedback) => {
  const response = await api.patch(`/messages/${messageId}/feedback`, { feedback });
  return response.data;
}

export const getModels = async () => {
  const response = await api.get("/models");
  return response.data;
};
