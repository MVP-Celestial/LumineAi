import userModel from "../models/user.model.js";
import jwt from "jsonwebtoken";
import { sendVerificationEmail } from "./recovery.controller.js";
import { SESSION_COOKIE, sessionCookieOptions, clearCookieOptions } from "../config/env.js";


export async function register(req, res) {

    const { name, username, email, password } = req.body;

    const isUserAlreadyExists = await userModel.findOne({
        $or: [{ email }, { username }]
    });

    if (isUserAlreadyExists) {
        return res.status(400).json({
            success: false,
            message: "User already exists"
        });
    }

    const user = await userModel.create({
        name,
        username,
        email,
        password
    });

    // the account exists now: a mail failure must not look like a failed sign-up,
    // or trying again only says "User already exists"
    const emailSent = await sendVerificationEmail(user).then(() => true, () => false);

    res.status(201).json({
        success: true,
        emailSent,
        user: { id: user._id, name: user.name, username: user.username, email: user.email },
    });
}

export async function verifyEmail(req, res) {

    const {token} = req.query;  //destructure the token

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);  //verifies the authenticity of a JSON Web Token (JWT) and extracts its underlying data payload using a secret key.

    
    

    const user = await userModel.findOne({email: decoded.email});

    if(!user) {
        return res.status(400).json({
            message: "Invalid Token",
            success: false,
            err: "user not found"
        })
    }

    user.isVerified = true;

    await user.save()

    const html = 
    `
    <h1>Email verified Successfully</h1>
    <p>Your Email has been verified. now you can login to your account</p>
    `

    return res.send(html);

    } catch (error) {
        return res.status(400).json({
            message: "Invalid Token",
        })
    }




}

export async function login(req, res) {
    const { email, password } = req.body;

    const user = await userModel.findOne({ email }).select("+password");

    if (!user) {
        return res.status(400).json({
            success: false,
            message: "User not found"
        });
    }

    if (!(await user.checkPassword(password))) {
        return res.status(400).json({
            success: false,
            message: "Invalid password"
        });
    }

    if (!user.isVerified) {
        return res.status(400).json({
            success: false,
            message: "Please verify your email before logging in"
        });
    }

    const token = jwt.sign({
        id: user._id,
        email: user.email,
        username: user.username,
        
    }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.cookie(SESSION_COOKIE, token, sessionCookieOptions)

    res.status(200).json({
        success: true,
        user: {
            id: user._id,
            name: user.name,
            username: user.username,
        }
    });
    
}

export async function getMe(req, res) {
    const userId = req.user.id;

    const user = await userModel.findById(userId).select("-password");

    if (!user) {
        return res.status(404).json({
            success: false,
            message: "User not found"
        });
    }

    res.status(200).json({
        message: "User fetched successfully",
        success: true,
        user
    });
}

export async function logout(req, res) {
    res.clearCookie(SESSION_COOKIE, clearCookieOptions);
    res.status(200).json({ success: true, message: "Logged out" });
}
