/**
 * Paytm CheckoutJS for Deccanwood. Journey checkout uses a different script URL.
 */
export function openDeccanwoodPaytm({ mid, orderId, txnToken, amount }) {
  if (!mid || !orderId || !txnToken || amount == null) {
    return Promise.reject(new Error('Paytm session is incomplete'))
  }

  const src = `https://secure.paytmpayments.com/merchantpgpui/checkoutjs/merchants/${mid}.js`

  return new Promise((resolve, reject) => {
    let settled = false
    function finish(result) {
      if (settled) return
      settled = true
      resolve(result)
    }

    const previous = document.querySelector('script[data-dw-paytm="1"]')
    if (previous) previous.remove()
    try {
      delete window.Paytm
    } catch {
      window.Paytm = undefined
    }

    const script = document.createElement('script')
    script.type = 'application/javascript'
    script.src = src
    script.async = true
    script.dataset.dwPaytm = '1'
    script.onerror = () => {
      if (!settled) reject(new Error('Could not load Paytm checkout'))
    }
    script.onload = () => {
      const checkout = window.Paytm?.CheckoutJS
      if (!checkout) {
        reject(new Error('Paytm checkout is not available'))
        return
      }
      const config = {
        root: '',
        flow: 'DEFAULT',
        data: {
          orderId: String(orderId),
          token: String(txnToken),
          tokenType: 'TXN_TOKEN',
          amount: String(amount),
        },
        merchant: {
          mid: String(mid),
          redirect: false,
        },
        payMode: {
          order: ['UPI', 'CC', 'DC', 'NB'],
        },
        handler: {
          transactionStatus(data) {
            const status = data?.STATUS || data?.status || ''
            try {
              window.Paytm?.CheckoutJS?.close?.()
            } catch {
              /* popup may already be closed */
            }
            finish({ status, raw: data || {} })
          },
          notifyMerchant(eventName, data) {
            if (eventName === 'APP_CLOSED' || eventName === 'CLOSE') {
              finish({ status: 'CLOSED', raw: data || {} })
            }
          },
        },
      }
      checkout.onLoad(() => {
        checkout.init(config).then(() => checkout.invoke()).catch((error) => {
          if (!settled) reject(error)
        })
      })
    }
    document.body.appendChild(script)
  })
}

export function bookingTimestamp(date = new Date()) {
  const pad = (value, size = 2) => String(value).padStart(size, '0')
  const offsetMinutes = -date.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMinutes)
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `.${pad(date.getMilliseconds(), 3)}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}
