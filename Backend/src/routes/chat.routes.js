import express, {Router} from 'express';
import { sendMessage, getChats, getMessages, deleteChat, updateChat, getModels, setMessageFeedback, getAttachment } from '../controller/chat.controller.js';
import { deleteAllChats } from '../controller/account.controller.js';
import { UPLOAD_LIMIT } from '../services/attachment.service.js';
import {authUser} from '../middleware/auth.middleware.js';

const chatRouter = Router();

chatRouter.get("/models", authUser, getModels); //models the user can pick
chatRouter.post("/message", authUser, express.json({ limit: UPLOAD_LIMIT }), sendMessage);  //talk to ai
chatRouter.get("/attachments/:id", authUser, getAttachment); //a file attached to a question
chatRouter.get("/", authUser, getChats); //retrieve all chats for a user that they have previously had with the ai
chatRouter.get("/chats/:chatId/messages", authUser, getMessages); //retrieve all messages for a specific chat that the user has previously had with the ai
chatRouter.patch("/chats/:chatId", authUser, updateChat); //pin, rename or archive a chat
chatRouter.patch("/messages/:messageId/feedback", authUser, setMessageFeedback); //like / dislike an answer
chatRouter.delete("/all", authUser, deleteAllChats); //delete every chat this user has
chatRouter.delete("/delete/:chatId", authUser, deleteChat); //delete a specific chat and all messages associated with it


export default chatRouter;

