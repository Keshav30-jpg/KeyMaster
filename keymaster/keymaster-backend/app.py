from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_mail import Mail, Message
import sqlite3, os, random, time

app = Flask(__name__)
CORS(app)  # allow frontend requests

# Configure mail (for real email OTP, use Gmail/SendGrid etc.)
app.config['MAIL_SERVER'] = 'smtp.gmail.com'
app.config['MAIL_PORT'] = 587
app.config['MAIL_USE_TLS'] = True
app.config['MAIL_USERNAME'] = 'sivakumarramesh212@gmail.com'   # replace
app.config['MAIL_PASSWORD'] = 'hyuc kuua nmgc mvup'      # replace
mail = Mail(app)

# ---------------- DATABASE ---------------- #
def init_db():
    conn = sqlite3.connect("keymaster.db")
    c = conn.cursor()
    c.execute("""CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE,
        master_hash TEXT
    )""")
    c.execute("""CREATE TABLE IF NOT EXISTS otps(
        email TEXT,
        code TEXT,
        expires INTEGER
    )""")
    c.execute("""CREATE TABLE IF NOT EXISTS entries(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT,
        data TEXT
    )""")
    conn.commit()
    conn.close()

init_db()

# ---------------- ROUTES ---------------- #

@app.route("/")
def home():
    return "✅ KeyMaster Flask Backend is running!"

# Register new user
@app.route("/register", methods=["POST"])
def register():
    data = request.json
    email = data.get("email")
    master_hash = data.get("master_hash")
    conn = sqlite3.connect("keymaster.db")
    try:
        conn.execute("INSERT INTO users (email, master_hash) VALUES (?,?)", (email, master_hash))
        conn.commit()
    except:
        conn.close()
        return jsonify({"msg":"User already exists"}), 400
    conn.close()
    return jsonify({"msg":"Registered successfully"})

# Send OTP (Login / Register)
@app.route("/send-otp", methods=["POST"])
def send_otp():
    data = request.json
    email = data.get("email")

    if not email:
        return jsonify({"msg": "Email required"}), 400

    code = str(random.randint(100000, 999999))
    expires = int(time.time()) + 300  # 5 minutes validity

    conn = sqlite3.connect("keymaster.db")
    c = conn.cursor()
    c.execute("DELETE FROM otps WHERE email=?", (email,))
    c.execute("INSERT INTO otps (email, code, expires) VALUES (?, ?, ?)", (email, code, expires))
    conn.commit()
    conn.close()

    # For testing mode, show OTP directly (frontend popup)
    print("Generated OTP for", email, ":", code)

    return jsonify({
        "msg": "OTP generated successfully.",
        "otp": code  # ✅ sent to frontend popup for testing
    })

# Verify Login
@app.route("/verify-login", methods=["POST"])
def verify_login():
    data = request.json
    email = data.get("email")
    master_hash = data.get("master_hash")
    otp = data.get("otp")

    conn = sqlite3.connect("keymaster.db")
    c = conn.cursor()
    c.execute("SELECT master_hash FROM users WHERE email=?",(email,))
    row = c.fetchone()
    if not row or row[0] != master_hash:
        return jsonify({"msg":"Invalid credentials"}), 401

    c.execute("SELECT code,expires FROM otps WHERE email=?",(email,))
    row = c.fetchone()
    if not row or row[0]!=otp or int(time.time())>row[1]:
        return jsonify({"msg":"Invalid/expired OTP"}), 401

    return jsonify({"msg":"Login success"})

# Save password entry
@app.route("/save-entry", methods=["POST"])
def save_entry():
    data = request.json
    email = data.get("email")
    enc_data = data.get("data")
    conn = sqlite3.connect("keymaster.db")
    conn.execute("INSERT INTO entries (email, data) VALUES (?,?)",(email, enc_data))
    conn.commit()
    conn.close()
    return jsonify({"msg":"Entry saved"})

# Get all saved entries
@app.route("/get-entries", methods=["POST"])
def get_entries():
    email = request.json.get("email")
    conn = sqlite3.connect("keymaster.db")
    c = conn.cursor()
    c.execute("SELECT data FROM entries WHERE email=?",(email,))
    rows = c.fetchall()
    conn.close()
    return jsonify([r[0] for r in rows])

# Delete user account
@app.route("/delete-user", methods=["POST"])
def delete_user():
    data = request.json
    email = data.get("email")

    conn = sqlite3.connect("keymaster.db")
    c = conn.cursor()
    c.execute("DELETE FROM entries WHERE email=?", (email,))
    c.execute("DELETE FROM otps WHERE email=?", (email,))
    c.execute("DELETE FROM users WHERE email=?", (email,))
    conn.commit()
    conn.close()
    return jsonify({"msg": "User and all data deleted successfully"})

# ---------------- Forgot Password Feature ---------------- #

@app.route("/forgot-password", methods=["POST"])
def forgot_password():
    data = request.json
    email = data.get("email")

    conn = sqlite3.connect("keymaster.db")
    c = conn.cursor()
    c.execute("SELECT * FROM users WHERE email=?", (email,))
    user = c.fetchone()
    if not user:
        conn.close()
        return jsonify({"msg": "No account found with that email"}), 404

    code = str(random.randint(100000, 999999))
    expires = int(time.time()) + 300

    c.execute("DELETE FROM otps WHERE email=?", (email,))
    c.execute("INSERT INTO otps (email, code, expires) VALUES (?,?,?)", (email, code, expires))
    conn.commit()
    conn.close()

    print("Password reset OTP for", email, ":", code)
    return jsonify({"msg": "OTP sent for password reset (check backend console)."})

@app.route("/reset-password", methods=["POST"])
def reset_password():
    data = request.json
    email = data.get("email")
    otp = data.get("otp")
    new_master_hash = data.get("new_master_hash")

    conn = sqlite3.connect("keymaster.db")
    c = conn.cursor()
    c.execute("SELECT code, expires FROM otps WHERE email=?", (email,))
    otp_row = c.fetchone()

    if not otp_row or otp_row[0] != otp or int(time.time()) > otp_row[1]:
        conn.close()
        return jsonify({"msg": "Invalid or expired OTP"}), 400

    c.execute("UPDATE users SET master_hash=? WHERE email=?", (new_master_hash, email))
    conn.commit()
    conn.close()
    return jsonify({"msg": "Password reset successful. You can now log in."})

if __name__ == "__main__":
    app.run(debug=True)

