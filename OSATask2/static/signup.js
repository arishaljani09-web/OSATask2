// Grab the HTML elements from signup.html
const signupForm = document.getElementById('signup-form');
const nameInput = document.getElementById('full-name');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const statusMessage = document.getElementById('status-message');

// Listen for when the user clicks "Create Account"
signupForm.addEventListener('submit', async function(event) {
    event.preventDefault();

    statusMessage.style.color = '#475569';
    statusMessage.textContent = 'Creating account...';

    try {
        // Send registration details to Python's /signup route
        const response = await fetch('/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: nameInput.value,
                email: emailInput.value,
                password: passwordInput.value
            })
        });

        const data = await response.json();

        if (response.ok) {
            statusMessage.style.color = '#10b981';
            statusMessage.textContent = data.message;
            // CONNECTION 4: Wait 1 second, then redirect browser to '/login'
            setTimeout(() => {
                window.location.href = data.redirect;
            }, 1000);
        } else {
            statusMessage.style.color = '#ef4444';
            statusMessage.textContent = data.error;
        }
    } catch (error) {
        statusMessage.style.color = '#ef4444';
        statusMessage.textContent = 'Server error. Make sure backend.py is running.';
    }
});