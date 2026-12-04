/**
 * VETRIE Careers embed widget
 * Usage:
 * <script src="{origin}/embed/careers.js" data-key="emb_xxx" data-target="#vetrie-careers" data-api="http://localhost:5001/api" async></script>
 * <div id="vetrie-careers"></div>
 */
;(function () {
  var script = document.currentScript
  if (!script) return

  var key = script.getAttribute('data-key')
  var targetSel = script.getAttribute('data-target') || '#vetrie-careers'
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
    console.error('[Vetrie Careers] data-key is required')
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
        } else if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, attrs[k])
        }
      })
    }
    ;(children || []).forEach(function (c) {
      if (c) node.appendChild(c)
    })
    return node
  }

  function fieldInput(field) {
    var wrap = el('div', { style: { marginBottom: '12px' } })
    wrap.appendChild(el('label', {
      style: { display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', color: '#1e293b' },
      text: field.label + (field.required ? ' *' : ''),
    }))
    var input
    if (field.type === 'textarea') {
      input = el('textarea', {
        name: field.key,
        required: field.required ? 'required' : undefined,
        rows: '3',
        style: {
          width: '100%', boxSizing: 'border-box', padding: '10px 12px',
          border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit',
        },
      })
    } else if (field.type === 'select') {
      input = el('select', {
        name: field.key,
        required: field.required ? 'required' : undefined,
        style: {
          width: '100%', boxSizing: 'border-box', padding: '10px 12px',
          border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit',
        },
      })
      input.appendChild(el('option', { value: '', text: 'Select' }))
      ;(field.options || []).forEach(function (opt) {
        input.appendChild(el('option', { value: opt, text: opt }))
      })
    } else {
      input = el('input', {
        name: field.key,
        type: field.type === 'number' ? 'number' : (field.type || 'text'),
        required: field.required ? 'required' : undefined,
        style: {
          width: '100%', boxSizing: 'border-box', padding: '10px 12px',
          border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit',
        },
      })
    }
    wrap.appendChild(input)
    return wrap
  }

  function render(mount, config) {
    var primary = (config.theme && config.theme.primaryColor) || '#0D6B68'
    var card = el('div', {
      style: {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        maxWidth: '560px',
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
      text: (config.theme && config.theme.welcomeText) || 'Careers',
    }))
    card.appendChild(el('p', {
      style: { margin: '0 0 16px', color: '#64748b', fontSize: '13px' },
      text: config.schoolName || '',
    }))

    if (!config.enabled) {
      card.appendChild(el('p', {
        style: { color: '#64748b', fontSize: '14px', margin: 0 },
        text: 'Careers applications are currently closed.',
      }))
      mount.innerHTML = ''
      mount.appendChild(card)
      return
    }

    var jobs = config.jobs || []
    if (jobs.length === 0) {
      card.appendChild(el('p', {
        style: { color: '#64748b', fontSize: '14px', margin: 0 },
        text: 'No open roles right now. Check back soon.',
      }))
      mount.innerHTML = ''
      mount.appendChild(card)
      return
    }

    var form = el('form')
    var jobWrap = el('div', { style: { marginBottom: '12px' } })
    jobWrap.appendChild(el('label', {
      style: { display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '4px', color: '#1e293b' },
      text: 'Position *',
    }))
    var jobSelect = el('select', {
      name: 'jobPostingId',
      required: 'required',
      style: {
        width: '100%', boxSizing: 'border-box', padding: '10px 12px',
        border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit',
      },
    })
    jobSelect.appendChild(el('option', { value: '', text: 'Select a role' }))
    jobs.forEach(function (job) {
      var label = job.title + (job.department ? ' — ' + job.department : '')
      if (job.positions) label += ' (' + job.positions + ' open)'
      var opt = el('option', { value: job.id, text: label })
      if (job.applyToken) opt.setAttribute('data-token', job.applyToken)
      jobSelect.appendChild(opt)
    })
    jobWrap.appendChild(jobSelect)

    var jobMeta = el('p', {
      style: { margin: '6px 0 0', color: '#64748b', fontSize: '12px', minHeight: '16px' },
    })
    jobWrap.appendChild(jobMeta)
    form.appendChild(jobWrap)

    jobSelect.addEventListener('change', function () {
      var job = jobs.find(function (j) { return j.id === jobSelect.value })
      if (!job) {
        jobMeta.textContent = ''
        return
      }
      var parts = []
      if (job.description) parts.push(job.description.slice(0, 160) + (job.description.length > 160 ? '…' : ''))
      if (job.closingDate) parts.push('Closes ' + String(job.closingDate).slice(0, 10))
      jobMeta.textContent = parts.join(' · ')
    })

    ;(config.fields || []).forEach(function (field) {
      form.appendChild(fieldInput(field))
    })

    if ((config.requiredDocs || []).length > 0) {
      form.appendChild(el('p', {
        style: { margin: '0 0 8px', color: '#64748b', fontSize: '12px' },
        text: 'Documents typically required after shortlisting: ' + config.requiredDocs.join(', ') + '.',
      }))
    }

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
      text: 'Submit application',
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
      var answers = {}
      ;(config.fields || []).forEach(function (field) {
        answers[field.key] = String(fd.get(field.key) || '')
      })
      var selectedOpt = jobSelect.options[jobSelect.selectedIndex]
      var applyToken = selectedOpt ? selectedOpt.getAttribute('data-token') : ''
      var payload = {
        embedPublicKey: key,
        jobPostingId: String(fd.get('jobPostingId') || '') || undefined,
        applyToken: applyToken || undefined,
        answers: answers,
      }

      fetch(apiBase + '/public/careers/apply', {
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
          jobMeta.textContent = ''
          status.style.color = '#16a34a'
          status.textContent = (result.body.data && result.body.data.message) || 'Thank you! Your application has been submitted.'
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
      console.error('[Vetrie Careers] target not found:', targetSel)
      return
    }
    mount.innerHTML = '<p style="font-family:system-ui;color:#64748b;font-size:14px">Loading careers…</p>'

    fetch(apiBase + '/public/careers/config/' + encodeURIComponent(key), {
      headers: { 'X-Embed-Key': key },
    })
      .then(function (res) { return res.json() })
      .then(function (body) {
        if (!body.success) throw new Error(body.message || 'Failed to load careers')
        render(mount, body.data)
      })
      .catch(function (err) {
        mount.innerHTML = '<p style="font-family:system-ui;color:#ef4444;font-size:14px">' +
          (err.message || 'Unable to load careers') + '</p>'
      })
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
