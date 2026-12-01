import sqlite3
from flask import Flask, render_template, request, redirect, url_for, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash

# 1. Create the Flask app and set a secret key to encrypt user login sessions
app = Flask(__name__)
app.secret_key = 'toka_fitness_secret_key_2026'
DB_NAME = 'toka_fitness.db'

# 2. Helper function to connect to SQLite and return rows as dictionaries
def get_db():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn

# 3. Create database tables automatically when the server starts
def init_db():
    with get_db() as conn:
        conn.executescript('''
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS user_plans (
                plan_id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                plan_type TEXT NOT NULL,
                title TEXT NOT NULL,
                details TEXT NOT NULL,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            );
        ''')

# ==========================================
# PAGE ROUTES (Connecting your HTML files)
# ==========================================

# Root URL ('/'): Checks if user is already logged in and routes them accordingly
@app.route('/')
def home():
    if 'user_id' in session:
        return redirect(url_for('dashboard'))  # Go to /dashboard if logged in
    return redirect(url_for('login'))          # Otherwise go to /login

# Signup URL ('/signup'): GET loads signup.html; POST saves a new user to SQLite
@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'GET':
        return render_template('signup.html')

    # Read JSON sent by signup.js
    data = request.get_json()
    full_name = data.get('name', '').strip()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not full_name or not email or len(password) < 8:
        return jsonify({'error': 'All fields are required and password must be 8+ characters.'}), 400

    # Hash the password for security before saving
    password_hash = generate_password_hash(password)

    try:
        conn = get_db()
        conn.execute(
            'INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)',
            (full_name, email, password_hash)
        )
        conn.commit()
        conn.close()
        # Send the '/login' URL back to signup.js so it can redirect the browser
        return jsonify({'message': 'Account created!', 'redirect': url_for('login')}), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'An account with this email already exists.'}), 409

# Login URL ('/login'): GET loads login.html; POST verifies credentials
@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'GET':
        return render_template('login.html')
    
    # Read JSON sent by login.js
    data = request.get_json()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE email = ?', (email,)).fetchone()
    conn.close()

    # If email exists and password matches the hash, save user info in session
    if user and check_password_hash(user['password_hash'], password):
        session['user_id'] = user['id']
        session['user_name'] = user['full_name']
        # Send the '/dashboard' URL back to login.js so it can redirect the browser
        return jsonify({'message': 'Login successful!', 'redirect': url_for('dashboard')}), 200
    
    return jsonify({'error': 'Invalid email or password.'}), 401

# Dashboard URL ('/dashboard'): Protected page that requires an active login session
@app.route('/dashboard')
def dashboard():
    # If someone visits /dashboard without logging in, send them back to /login
    if 'user_id' not in session:
        return redirect(url_for('login'))
    return render_template('dashboard.html', user_name=session.get('user_name'))

# Logout URL ('/logout'): Wipes the login session and sends user back to /login
@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login'))

# ==========================================
# DATA API (Used by dashboard.js)
# ==========================================

@app.route('/api/dashboard-data', methods=['GET'])
def get_dashboard_data():
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db()
    plans = conn.execute(
        'SELECT plan_id, plan_type, title, details FROM user_plans WHERE user_id = ?',
        (session['user_id'],)
    ).fetchall()
    conn.close()

    plans_list = [dict(row) for row in plans]

    # Fallback sample plans if the user hasn't added any yet
    if not plans_list:
        plans_list = [
            {"plan_type": "Workout", "title": "Full Body Strength", "details": "3 sets of 12 reps — Squats, Pushups, Dumbbell Rows"},
            {"plan_type": "Nutrition", "title": "High Protein Cut", "details": "2,100 kcal daily target • 160g Protein • 2.5L Water"}
        ]

    return jsonify({
        'user_name': session.get('user_name', 'Athlete'),
        'daily_steps': 8432,
        'step_goal': 10000,
        'calories_burned': 640,
        'active_minutes': 48,
        'heart_rate_avg': 72,
        'plans': plans_list
    })

if __name__ == '__main__':
    init_db()
    app.run(debug=True, port=5000)