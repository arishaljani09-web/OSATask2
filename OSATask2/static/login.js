// Grab the HTML elements we need to read and update
const loginForm = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const statusMessage = document.getElementById('status-message');

// Listen for when the user clicks "Sign In"
loginForm.addEventListener('submit', async function(event) {
    // Prevent the browser from refreshing the page
    event.preventDefault();

    statusMessage.style.color = '#475569';
    statusMessage.textContent = 'Signing in...';

    try {
        // Send the email and password to Python's /login route
        const response = await fetch('/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: emailInput.value,
                password: passwordInput.value
            })
        });

        const data = await response.json();

        if (response.ok) {
            statusMessage.style.color = '#10b981';
            statusMessage.textContent = data.message;
            // CONNECTION 2: Redirect browser to '/dashboard' (sent by backend.py)
            window.location.href = data.redirect;
        } else {
            statusMessage.style.color = '#ef4444';
            statusMessage.textContent = data.error;
        }
    } catch (error) {
        statusMessage.style.color = '#ef4444';
        statusMessage.textContent = 'Server error. Make sure backend.py is running.';
    }
});