const verifyRecaptcha = async (req, res, next) => {
    const token = req.body?.recaptchaToken || req.body?.['g-recaptcha-response'];
    const secret = process.env.RECAPTCHA_SECRET_KEY;

    if (!secret) {
        console.warn('RECAPTCHA_SECRET_KEY is not set - skipping reCAPTCHA verification');
        return next();
    }

    if (!token) {
        return res.status(400).json({ message: 'Please complete the reCAPTCHA' });
    }

    try {
        const params = new URLSearchParams({
            secret,
            response: token,
            remoteip: req.ip || ''
        });

        const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString()
        });

        const data = await response.json();

        if (!data.success) {
            return res.status(400).json({ message: 'reCAPTCHA verification failed. Please try again.' });
        }

        return next();
    } catch (error) {
        console.error('reCAPTCHA verification error:', error);
        return res.status(502).json({ message: 'Could not verify reCAPTCHA. Please try again.' });
    }
};

module.exports = { verifyRecaptcha };
