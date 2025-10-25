import React, { useState } from 'react'
import CryptoJS from 'crypto-js'

const API = "http://127.0.0.1:5000"

export default function App() {
  const [stage, setStage] = useState('login')
  const [email, setEmail] = useState('')
  const [masterPassword, setMasterPassword] = useState('')
  const [otpInput, setOtpInput] = useState('')
  const [entries, setEntries] = useState([])
  const [search, setSearch] = useState('')
  const [website, setWebsite] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [theme, setTheme] = useState('dark')

  const [cooldown, setCooldown] = useState(0)
  const themes = ["dark", "light"]

  const toggleTheme = () => {
    const currentIndex = themes.indexOf(theme)
    const nextIndex = (currentIndex + 1) % themes.length
    setTheme(themes[nextIndex])
  }

  const nextTheme = theme === "dark" ? "Light" : "Dark"
  const isValidEmail = (email) => /\S+@\S+\.\S+/.test(email)

  // ---- Register ----
  const register = async () => {
    if (!email || !masterPassword) { setMessage("Enter email + password"); return }
    if (!isValidEmail(email)) { setMessage("Enter a valid email"); return }
    try {
      const res = await fetch(API + "/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          master_hash: CryptoJS.SHA256(masterPassword).toString()
        })
      })
      const data = await res.json()
      setMessage(data.msg)
    } catch {
      setMessage("Register error")
    }
  }

  // ---- Send OTP ----
  const sendOtp = async () => {
    if (!email) { setMessage('Enter email first'); return }
    if (!isValidEmail(email)) { setMessage("Enter a valid email"); return }
    try {
      const res = await fetch(API + "/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      })
      const data = await res.json()
      setMessage(data.msg)

      // ✅ Show OTP in popup (for testing/demo)
    if (data.otp) {
      alert(`Your OTP is: ${data.otp}`)
    }

    // Start cooldown timer
    setCooldown(30)
    const interval = setInterval(() => {
      setCooldown(prev => {
        if (prev <= 1) { clearInterval(interval); return 0 }
        return prev - 1
      })
    }, 1000)

  } catch (err) {
    console.error(err)
    setMessage("Error sending OTP")
  }
}

  // ---- Login ----
  const handleLogin = async () => {
    if (!masterPassword) { setMessage("Enter master password"); return }
    try {
      const res = await fetch(API + "/verify-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          master_hash: CryptoJS.SHA256(masterPassword).toString(),
          otp: otpInput
        })
      })
      if (!res.ok) {
        const errData = await res.json()
        setMessage(errData.msg)
        return
      }

      const entriesRes = await fetch(API + "/get-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      })
      const encList = await entriesRes.json()

      const pass = CryptoJS.SHA256(masterPassword).toString()
      const decrypted = encList.map(cipher => {
        try {
          const bytes = CryptoJS.AES.decrypt(cipher, pass)
          const json = bytes.toString(CryptoJS.enc.Utf8)
          return JSON.parse(json)
        } catch {
          return null
        }
      }).filter(Boolean)

      setEntries(decrypted.flat())
      setStage("dashboard")
      setMessage("Login success")
    } catch {
      setMessage("Login error")
    }
  }

  // ---- Logout ----
  const logout = () => {
    setStage('login')
    setMasterPassword('')
    setOtpInput('')
    setEntries([])
    setMessage('Locked.')
  }

  // ---- Add Entry ----
  const addEntry = async () => {
    if (!website) { setMessage('Website required'); return }
    const newEntry = { id: Date.now(), website, username, password }
    const newEntries = [...entries, newEntry]

    const pass = CryptoJS.SHA256(masterPassword).toString()
    const cipher = CryptoJS.AES.encrypt(JSON.stringify(newEntries), pass).toString()

    try {
      await fetch(API + "/save-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, data: cipher })
      })
      setEntries(newEntries)
      setWebsite(''); setUsername(''); setPassword('')
      setMessage("Saved")
    } catch {
      setMessage("Save failed")
    }
  }

  // ---- Password Generator ----
  const generatePassword = (length = 16) => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+~`|}{[]:;?><,./-='
    setPassword(Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join(''))
  }

  // ---- Password Strength ----
  const strength = (pwd) => {
    if (!pwd) return ''
    let score = 0
    if (pwd.length >= 8) score++
    if (pwd.length >= 12) score++
    if (/[A-Z]/.test(pwd)) score++
    if (/[0-9]/.test(pwd)) score++
    if (/[^A-Za-z0-9]/.test(pwd)) score++
    if (score <= 2) return 'Weak'
    if (score <= 4) return 'Medium'
    return 'Strong'
  }

  // ---- Copy / Toggle / Delete ----
  const copy = async (txt) => {
    try {
      await navigator.clipboard.writeText(txt)
      setMessage('Copied to clipboard')
    } catch {
      setMessage('Copy failed')
    }
  }

  const toggleView = (id) => {
    setEntries(entries.map(e => e.id === id ? { ...e, show: !e.show } : e))
  }

  const deleteEntry = async (id) => {
    if (!window.confirm("Are you sure you want to delete this password?")) return
    const newEntries = entries.filter(e => e.id !== id)
    setEntries(newEntries)
    await fetch(API + "/save-entry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, data: JSON.stringify(newEntries) })
    })
    setMessage("Deleted")
  }

  const deleteUser = async () => {
    if (!window.confirm("⚠️ Are you sure? This will permanently delete your account and all saved data.")) return
    try {
      const res = await fetch(API + "/delete-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      })
      const data = await res.json()
      setMessage(data.msg)
      setStage("login")
      setEmail("")
      setMasterPassword("")
      setEntries([])
    } catch {
      setMessage("Error deleting user")
    }
  }

  const filtered = entries.filter(e => e.website.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className={`app ${theme}`}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "20px" }}>
        <h1 style={{ margin: 0 }}>🔑 KeyMaster</h1>
        <button onClick={toggleTheme}>Switch to {nextTheme}</button>
      </header>

      {stage === 'login' ? (
        <div className="card">
          <h2>Login / Register</h2>
          <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" />
          <input type="password" value={masterPassword} onChange={e => setMasterPassword(e.target.value)} placeholder="Master password" />
          <p className="password-strength">Password Strength: <strong>{strength(masterPassword)}</strong></p>

          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={register}>Register</button>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input value={otpInput} onChange={e => setOtpInput(e.target.value)} placeholder="Enter OTP" />
            <button onClick={sendOtp} disabled={cooldown > 0}>
              {cooldown > 0 ? `Wait ${cooldown}s` : "Send OTP"}
            </button>
          </div>

          <button onClick={handleLogin}>Unlock KeyMaster</button>

          <button
            onClick={() => {
              setStage("reset")
              setMessage("")
              setOtpInput("")
              setMasterPassword("")
            }}
            style={{
              background: "transparent",
              color: "var(--accent)",
              border: "none",
              marginTop: "10px",
              textDecoration: "underline",
              cursor: "pointer"
            }}
          >
            Forgot Password?
          </button>

          <p className="msg">{message}</p>
        </div>
      ) : stage === 'reset' ? (
        <div className="card">
          <button
  onClick={() => setStage("login")}
  style={{
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    background: "var(--accent)",
    color: "#0f172a",
    border: "none",
    fontSize: "15px",
    fontWeight: "600",
    padding: "8px 14px",
    borderRadius: "10px",
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
    transition: "all 0.25s ease",
    marginBottom: "12px",
  }}
  onMouseOver={e => {
    e.currentTarget.style.transform = "translateY(-2px)"
    e.currentTarget.style.boxShadow = "0 6px 16px rgba(0,0,0,0.3)"
  }}
  onMouseOut={e => {
    e.currentTarget.style.transform = "translateY(0)"
    e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.2)"
  }}
>
  ⟨ Back
</button>

          <h2>Reset Master Password</h2>
          <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Enter your Email" />

          <div style={{ display: "flex", gap: 8 }}>
            <input value={otpInput} onChange={e => setOtpInput(e.target.value)} placeholder="Enter OTP" />
            <button onClick={async () => {
              try {
                const res = await fetch(API + "/forgot-password", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ email })
                })
                const data = await res.json()
                setMessage(data.msg)
              } catch {
                setMessage("Error sending reset OTP")
              }
            }}>
              Send OTP
            </button>
          </div>

          <input
            type="password"
            placeholder="Enter new Master Password"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
          <input
            type="password"
            placeholder="Confirm new Master Password"
            value={username} // reused as confirm
            onChange={e => setUsername(e.target.value)}
          />
          <button
            onClick={async () => {
              if (password !== username) {
                setMessage("Passwords do not match")
                return
              }
              try {
                const res = await fetch(API + "/reset-password", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    email,
                    otp: otpInput,
                    new_master_hash: CryptoJS.SHA256(password).toString()
                  })
                })
                const data = await res.json()
                setMessage(data.msg)
                if (res.ok) {
                  setStage("login")
                  setPassword("")
                  setUsername("")
                }
              } catch {
                setMessage("Error resetting password")
              }
            }}
          >
            Confirm Reset
          </button>
          <p className="msg">{message}</p>
        </div>
      ) : (
        <div className="grid">
          <div className="card">
            <h2>Quick Add</h2>
            <input value={website} onChange={e => setWebsite(e.target.value)} placeholder="Website" />
            <input value={username} onChange={e => setUsername(e.target.value)} placeholder="Username" />
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" />
              <button onClick={() => generatePassword(16)}>Generate</button>
            </div>
            <p>Password strength: <strong>{strength(password)}</strong></p>

            <div className="button-group">
              <button onClick={addEntry}>Save</button>
              <button onClick={logout}>Lock & Logout</button>
              <button onClick={deleteUser} style={{ background: "#ef4444", color: "#fff" }}>
                Delete My Account
              </button>
            </div>

            <p className="msg">{message}</p>
          </div>

          <div className="card">
            <h2>Saved Passwords</h2>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by website" />
            <div className="list">
              {filtered.length === 0 ? (
                <p>No entries</p>
              ) : (
                filtered.map(ent => (
                  <div key={ent.id} className="entry">
                    <div className="entry-left">
                      <img
                        src={`https://www.google.com/s2/favicons?sz=32&domain=${ent.website}`}
                        alt="icon"
                        className="favicon"
                      />
                      <div className="entry-meta">
                        <span className="entry-website">{ent.website}</span>
                        <span className="entry-username">{ent.username}</span>
                        {ent.show && (
                          <span className="entry-password">
                            <strong>Password:</strong> <span className="mono">{ent.password}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="actions">
                      <button className="btn copy" onClick={() => copy(ent.password)}>Copy</button>
                      <button className="btn view" onClick={() => toggleView(ent.id)}>
                        {ent.show ? "Hide" : "View"}
                      </button>
                      <button className="btn delete" onClick={() => deleteEntry(ent.id)}>Delete</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <footer>Backend-connected demo — not for real production use.</footer>
    </div>
  )
}


