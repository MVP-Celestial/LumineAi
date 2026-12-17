import { initializeSocketConnection } from "../service/chat.socket"
import { sendMessage } from "../service/chat.api"
import { useDispatch } from "react-redux"
import { setCurrentChatId, setError, setLoading } from "../chat.slice"



export const useChat = () => {

    const dispatch = useDispatch()

    async function handleSendMessage(message, chatId, options = {}) {
        dispatch(setLoading(true))
        dispatch(setError(null))

        try {
            const data = await sendMessage({ message, chatId, ...options })
            if (data.chat) dispatch(setCurrentChatId(data.chat._id)) // none for incognito chats
            return data
        } catch (error) {
            // user pressed stop / started a new thread: not an error
            if (error.code === 'ERR_CANCELED' || error.name === 'CanceledError') throw error
            dispatch(setError(
                error.response?.data?.message ||
                (error.response ? `Unable to send message (HTTP ${error.response.status})` : 'Can’t reach the server. Is the backend running?')
            ))
            throw error
        } finally {
            dispatch(setLoading(false))
        }
    }

    return {
        initializeSocketConnection,
        handleSendMessage
    }
}
