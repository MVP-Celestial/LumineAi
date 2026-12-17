import { io } from "socket.io-client";
import { SOCKET_URL } from '../../../app/config'

let socket = null

// Single shared connection (guards against duplicate sockets on re-render / StrictMode).
export const initializeSocketConnection = () => {
    if (socket) return socket

    socket = io(SOCKET_URL, {
        withCredentials: true,
    })

    socket.on("connect", () => {
        console.log("Connected to socket server with id:", socket.id)
    })

    return socket
}

export const getSocket = () => socket
