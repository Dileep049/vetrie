/**
 * VETRIE Student Enquiry embed widget
 * Usage:
 * <script src="{origin}/embed/enquiry.js" data-key="emb_xxx" data-target="#vetrie-enquiry" data-api="http://localhost:5001/api" async></script>
 * <div id="vetrie-enquiry"></div>
 */
;(function () {
  var script = document.currentScript
  if (!script) return

  var key = script.getAttribute('data-key')
  var targetSel = script.getAttribute('data-target') || '#vetrie-enquiry'
  var apiBase = script.getAttribute('data-api') || ''
  if (!apiBase) {
    try {
      apiBase = new URL(script.src).origin.replace(/\/$/, '') + '/api'
    } catch (e) {
      apiBase = '/api'
    }
  }
  apiBase = apiBase.replace(/\/$/, '')

  if (!key) {
    console.error('[Vetrie Enquiry] data-key is required')
    return
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag)
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'style' && typeof attrs[k] === 'object') {
          Object.assign(node.style, attrs[k])
        } else if (k === 'text') {
          node.textContent = attrs[k]
        } else {
          node.setAttribute(k, attrs[k])
        }
      })
    }
    ;(children || []).forEach(function (c) {
      if (c) node.appendChild(c)
    })
    return node
  }

  function field(label, name, type, required) {
    var wrap = el('div', { style: { marginBottom: '12px' } })
    wrap.appendChild(el('label', {
      style: { display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', color: '#1e293b' },
      text: label + (required ? ' *' : ''),
    }))
    var input = el(type === 'textarea' ? 'textarea' : 'input', {
      name: name,
      required: required ? 'required' : undefined,
      style: {
        width: '100%',
        boxSizing: 'border-box',
        padding: '10px 12px',
        border: '1px solid #cbd5e1',
        borderRadius: '8px',
        fontSize: '14px',
        fontFamily: 'inherit',
      },
    })
    if (type === 'textarea') {
      input.setAttribute('rows', '3')
    } else if (type !== 'textarea') {
      input.setAttribute('type', type || 'text')
    }
    wrap.appendChild(input)
    return wrap
  }

  function render(mount, config) {
    var primary = (config.theme && config.theme.primaryColor) || '#0D6B68'
    var card = el('div', {
      style: {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        maxWidth: '480px',
        margin: '0 auto',
        padding: '20px',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        background: '#fff',
        boxShadow: '0 1px 3px rgba(0,0,0,.06)',
      },
    })

    if (config.theme && config.theme.logoUrl) {
      card.appendChild(el('img', {
        src: config.theme.logoUrl,
        alt: config.schoolName || '',
        style: { maxHeight: '48px', marginBottom: '12px' },
      }))
    }

    card.appendChild(el('h3', {
      style: { margin: '0 0 4px', color: primary, fontSize: '20px' },
      text: (config.theme && config.theme.welcomeText) || 'Student Enquiry',
    }))
    card.appendChild(el('p', {
      style: { margin: '0 0 16px', color: '#64748b', fontSize: '13px' },
      text: config.schoolName || '',
    }))

    var form = el('form')
    form.appendChild(field('Student name', 'studentName', 'text', true))
    form.appendChild(field('Class / Grade interested', 'applyingForClass', 'text', true))
    form.appendChild(field('Parent / Guardian name', 'parentName', 'text', true))
    form.appendChild(field('Parent phone', 'parentPhone', 'tel', true))
    form.appendChild(field('Parent email', 'parentEmail', 'email', true))
    form.appendChild(field('Preferred academic year', 'preferredAcademicYear', 'text', false))
    form.appendChild(field('Message', 'notes', 'textarea', false))

    var status = el('div', { style: { marginTop: '8px', fontSize: '13px', minHeight: '18px' } })
    var btn = el('button', {
      type: 'submit',
      style: {
        width: '100%',
        marginTop: '8px',
        padding: '12px',
        border: 'none',
        borderRadius: '8px',
        background: primary,
        color: '#fff',
        fontWeight: '600',
        fontSize: '14px',
        cursor: 'pointer',
      },
      text: 'Submit enquiry',
    })
    form.appendChild(btn)
    form.appendChild(status)
    card.appendChild(form)
    mount.innerHTML = ''
    mount.appendChild(card)

    form.addEventListener('submit', function (e) {
      e.preventDefault()
      status.textContent = 'Submitting…'
      status.style.color = '#64748b'
      btn.disabled = true

      var fd = new FormData(form)
      var payload = {
        embedPublicKey: key,
        studentName: String(fd.get('studentName') || ''),
        applyingForClass: String(fd.get('applyingForClass') || ''),
        parentName: String(fd.get('parentName') || ''),
        parentPhone: String(fd.get('parentPhone') || ''),
        parentEmail: String(fd.get('parentEmail') || ''),
        preferredAcademicYear: String(fd.get('preferredAcademicYear') || '') || undefined,
        notes: String(fd.get('notes') || '') || undefined,
      }

      fetch(apiBase + '/public/enquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Embed-Key': key,
        },
        body: JSON.stringify(payload),
      })
        .then(function (res) { return res.json().then(function (body) { return { ok: res.ok, body: body } }) })
        .then(function (result) {
          if (!result.ok || !result.body.success) {
            throw new Error((result.body && result.body.message) || 'Submission failed')
          }
          form.reset()
          status.style.color = '#16a34a'
          var eid = result.body.data && result.body.data.enquiryId
          status.textContent = eid
            ? ('Thank you! Enquiry ' + eid + ' has been submitted.')
            : 'Thank you! Your enquiry has been submitted.'
        })
        .catch(function (err) {
          status.style.color = '#ef4444'
          status.textContent = err.message || 'Something went wrong'
        })
        .finally(function () {
          btn.disabled = false
        })
    })
  }

  function boot() {
    var mount = document.querySelector(targetSel)
    if (!mount) {
      console.error('[Vetrie Enquiry] target not found:', targetSel)
      return
    }
    mount.innerHTML = '<p style="font-family:system-ui;color:#64748b;font-size:14px">Loading enquiry form…</p>'

    fetch(apiBase + '/public/enquiries/config/' + encodeURIComponent(key), {
      headers: { 'X-Embed-Key': key },
    })
      .then(function (res) { return res.json() })
      .then(function (body) {
        if (!body.success) throw new Error(body.message || 'Failed to load form')
        render(mount, body.data)
      })
      .catch(function (err) {
        mount.innerHTML = '<p style="font-family:system-ui;color:#ef4444;font-size:14px">' +
          (err.message || 'Unable to load enquiry form') + '</p>'
      })
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
