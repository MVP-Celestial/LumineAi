import { Server } from "socket.io";
import { CLIENT_URLS } from "../config/env.js";

let io;

export function initSocket(httpServer) {
    io = new Server(httpServer, {
        cors: {
            origin: CLIENT_URLS,
            credentials: true,
        }
    });

    console.log("Socket.io Server is running...");

    io.on("connection", (socket) => {
        console.log(`User connected: ${socket.id}`);
    });
}

export function getIO() {
    if (!io) {
        throw new Error("Socket.io not initialized!");
    }

    return io;

}