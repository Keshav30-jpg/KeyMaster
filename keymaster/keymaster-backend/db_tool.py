import sqlite3

conn = sqlite3.connect("keymaster.db")
c = conn.cursor()

# 👇 change this to your test email
email = "sivakumarramesh212@gmail.com"

c.execute("DELETE FROM users WHERE email=?", (email,))
c.execute("DELETE FROM entries WHERE email=?", (email,))
c.execute("DELETE FROM otps WHERE email=?", (email,))

conn.commit()
conn.close()

print(f"✅ Deleted all data for {email}")
