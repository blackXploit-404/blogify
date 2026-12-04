const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/user');
const { auth } = require('../middleware/auth');
const { verifyRecaptcha } = require('../middleware/recaptcha');
const { sendVerificationEmail, sendPasswordResetEmail, sendSuccessResetEmail, sendWelcomeEmail } = require('../utils/email');
require('dotenv').config();
const rateLimit = require('express-rate-limit');
const router = express.Router();

const tokenCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 24 * 60 * 60 * 1000
};

// Rate limiter for password reset endpoints — 5 requests per 15 minutes per IP
const passwordResetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { message: 'Too many password reset attempts. Please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const verificationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { message: 'Too many verification requests. Please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 1 minute between OTP resends

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();


const issueVerificationOtp = async (user) => {
    const otp = user.generateOTP();
    await user.save();

    try {
        await sendVerificationEmail({ toEmail: user.email, otp });
        user.otpLastSentAt = new Date();
        await user.save();
        return { emailSent: true };
    } catch (error) {
        console.error('Failed to send verification email:', error);
        return { emailSent: false };
    }
};

const serializeUser = (user) => ({
    id: user._id,
    name: user.name,
    username: user.username || '',
    email: user.email,
    role: user.role,
    isVerified: user.isVerified,
    bio: user.bio || '',
    profilePicture: user.profilePicture || '',
    socialHandles: {
        twitter: user.socialHandles?.twitter || '',
        github: user.socialHandles?.github || '',
        linkedin: user.socialHandles?.linkedin || '',
        website: user.socialHandles?.website || '',
        instagram: user.socialHandles?.instagram || ''
    }
});

router.post('/register', verificationLimiter, [
    body('name').notEmpty().withMessage('Name is required'),
    body('username')
        .trim()
        .matches(/^[a-zA-Z0-9_.]{3,20}$/)
        .withMessage('Username must be 3-20 characters and only letters, numbers, underscore, dot'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { name, username, password, role } = req.body;
        const email = normalizeEmail(req.body.email);
        const normalizedUsername = username.trim().toLowerCase();

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            if (existingUser.isVerified) {
                return res.status(409).json({
                    message: 'An account with this email already exists. Please log in.',
                    code: 'EMAIL_IN_USE'
                });
            }

           
            const { emailSent } = await issueVerificationOtp(existingUser);

            return res.status(200).json({
                message: emailSent
                    ? 'Your account is not verified yet. We sent a new OTP to your email.'
                    : 'Your account is not verified yet, but we could not send the OTP email. Please request a new code.',
                requiresVerification: true,
                emailSent,
                email: existingUser.email
            });
        }

        const existingUsername = await User.findOne({ username: normalizedUsername });
        if (existingUsername) {
            return res.status(400).json({ message: 'Username is already taken' });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = new User({
            name,
            username: normalizedUsername,
            email,
            password: hashedPassword,
            role: role || 'user'
        });

        const { emailSent } = await issueVerificationOtp(user);

        res.status(201).json({
            message: emailSent
                ? 'User registered. Please check your email for the OTP.'
                : 'Account created, but we could not send the OTP email. Please request a new code.',
            requiresVerification: true,
            emailSent,
            email: user.email
        });
    } catch (error) {
        console.error(error);
        if (error.code === 11000) {
            const field = Object.keys(error.keyPattern || {})[0] || 'field';
            return res.status(409).json({
                message: field === 'username'
                    ? 'Username is already taken'
                    : 'An account with this email already exists. Please log in.'
            });
        }
        res.status(500).json({ message: 'Registration failed. Please try again.' });
    }
});

router.post('/login', [
    body('identifier').notEmpty().withMessage('Email or username is required'),
    body('password').notEmpty().withMessage('Password is required')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { identifier, password } = req.body;
        const normalizedIdentifier = identifier.trim().toLowerCase();

        const user = await User.findOne({
            $or: [
                { email: normalizedIdentifier },
                { username: normalizedIdentifier }
            ]
        });
        if (!user) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        if (!user.isVerified) {
            return res.status(403).json({
                message: 'Email not verified. Please enter the OTP sent to your inbox or request a new one.',
                requiresVerification: true,
                email: user.email
            });
        }

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET.trim(),
            { expiresIn: '24h' }
        );

        res.cookie('token', token, tokenCookieOptions);

        res.json({
            message: 'Login successful',
            token,
            user: serializeUser(user)
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
});

router.get('/me', auth, async (req, res) => {
    try {
        res.json({
            user: serializeUser(req.user)
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
});

router.get('/verify-email', async (req, res) => {
    try {
        const { token } = req.query;
        console.log('Verify email request received with token:', token);
        
        if (!token) {
            return res.status(400).json({ message: 'Verification token is required' });
        }

        const user = await User.findOne({ verificationToken: token });
        console.log('User found:', user ? user.email : 'No user found');
        
        if (!user) {
            return res.status(400).json({ message: 'Invalid or expired verification token' });
        }

        user.isVerified = true;
        user.verificationToken = undefined;
        await user.save();
        console.log('User verified successfully:', user.email);

        res.json({ message: 'Email verified successfully' });
    } catch (error) {
        console.error('Verification error:', error);
        res.status(500).json({ message: 'Server error during verification' });
    }
});

router.post('/verify-otp', async (req, res) => {
    try {
        const email = normalizeEmail(req.body.email);
        const otp = String(req.body.otp || '').trim();
        console.log('OTP verification request:', email);

        if (!email || !otp) {
            return res.status(400).json({ message: 'Email and OTP are required' });
        }

        const user = await User.findOne({ email });
        console.log('User found:', user ? user.email : 'No user found');

        if (!user) {
            return res.status(404).json({ message: 'User not found. Please register again.' });
        }

        if (user.isVerified) {
            return res.status(400).json({ message: 'This email is already verified. Please log in.' });
        }

        if (!user.otp) {
            return res.status(400).json({ message: 'No OTP found for this account. Please request a new one.' });
        }

        if (user.otp !== otp) {
            return res.status(400).json({ message: 'Invalid OTP' });
        }

        if (!user.otpExpiry || user.otpExpiry < new Date()) {
            return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
        }

        user.isVerified = true;
        user.otp = undefined;
        user.otpExpiry = undefined;
        user.otpLastSentAt = undefined;
        await user.save();
        console.log('User verified successfully:', user.email);

        // Send welcome email (fire and forget)
        sendWelcomeEmail({ toEmail: user.email, name: user.name }).catch(err =>
            console.error('Failed to send welcome email:', err)
        );

        // GENERATE TOKEN AFTER VERIFICATION
        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET.trim(),
            { expiresIn: '24h' }
        );

        res.cookie('token', token, tokenCookieOptions);

        res.json({ 
            message: 'Email verified successfully',
            token,
            user: serializeUser(user)
        });
    } catch (error) {
        console.error('OTP verification error:', error);
        res.status(500).json({ message: 'Server error during verification' });
    }
});


router.post('/resend-verification', verificationLimiter, [
    body('email').isEmail().withMessage('Valid email is required')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const email = normalizeEmail(req.body.email);
        const user = await User.findOne({ email });

        if (!user) {
            return res.status(404).json({ message: 'No account found with this email. Please register.' });
        }

        if (user.isVerified) {
            return res.status(400).json({ message: 'This email is already verified. Please log in.' });
        }

        if (user.otpLastSentAt) {
            const elapsed = Date.now() - new Date(user.otpLastSentAt).getTime();
            if (elapsed < OTP_RESEND_COOLDOWN_MS) {
                const retryAfter = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
                return res.status(400).json({
                    message: `Please wait ${retryAfter}s before requesting another OTP.`,
                    retryAfter
                });
            }
        }

        const { emailSent } = await issueVerificationOtp(user);
        if (!emailSent) {
            return res.status(502).json({ message: 'Could not send the verification email. Please try again shortly.' });
        }

        res.json({
            message: 'A new OTP has been sent to your email.',
            requiresVerification: true,
            email: user.email
        });
    } catch (error) {
        console.error('Resend verification error:', error);
        res.status(500).json({ message: 'Server error while resending the OTP' });
    }
});

// ─── Password Reset Flow ( note for devs )
router.post('/forgot-password', passwordResetLimiter, verifyRecaptcha, [
    body('email').isEmail().withMessage('Valid email is required')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { email: rawEmail } = req.body;
        const email = normalizeEmail(rawEmail);
        const user = await User.findOne({ email });

        if (!user) {
            return res.json({ message: 'If an account with that email exists, a reset OTP has been sent.' });
        }

        const otp = user.generatePasswordResetOTP();
        await user.save();

        await sendPasswordResetEmail({ toEmail: user.email, otp });

        res.json({ message: 'If an account with that email exists, a reset OTP has been sent.' });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

router.post('/reset-password', passwordResetLimiter, verifyRecaptcha, [
    body('email').isEmail().withMessage('Valid email is required'),
    body('otp').notEmpty().withMessage('OTP is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const otp = String(req.body.otp || '').trim();
        const newPassword = req.body.newPassword;
        const email = normalizeEmail(req.body.email);
        const user = await User.findOne({ email });

        if (!user) {
            return res.status(400).json({ message: 'Invalid or expired reset request' });
        }

        if (!user.resetPasswordOtp || user.resetPasswordOtp !== otp) {
            return res.status(400).json({ message: 'Invalid OTP' });
        }

        if (user.resetPasswordOtpExpiry < new Date()) {
            return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
        }

        user.password = await bcrypt.hash(newPassword, 12);
        user.resetPasswordOtp = undefined;
        user.resetPasswordOtpExpiry = undefined;
        await user.save();

        sendSuccessResetEmail({ toEmail: user.email }).catch(err =>
            console.error('Failed to send password reset success email:', err)
        );

        res.json({ message: 'Password reset successful. You can now log in with your new password.' });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

router.post('/logout', (req, res) => {
    res.clearCookie('token', tokenCookieOptions);
    res.json({ message: 'Logged out successfully' });
});

module.exports = router;
