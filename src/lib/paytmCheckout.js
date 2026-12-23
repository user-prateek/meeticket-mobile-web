const PAYTM_MESSAGE_SOURCE = 'meeticket-paytm'

/** Paytm CheckoutJS overlay node. Paytm moves this to document.body by default. */
export const PAYTM_CHECKOUT_ROOT_ID = 'paytm-checkoutjs'
/** In-page host that keeps the Paytm iframe inside the checkout screen. */
export const PAYTM_CHECKOUT_HOST_ID = 'mt-paytm-checkout-host'
export const PAYTM_CHECKOUT_HOST = `#${PAYTM_CHECKOUT_HOST_ID}`

let containCleanup = null

/**
 * Load Paytm CheckoutJS from the URL returned by pg/initiate (`checkoutJsUrl`).
 */
export function loadPaytmCheckoutScript(checkoutJsUrl) {
  if (!checkoutJsUrl) {
    return Promise.reject(new Error('Paytm checkoutJsUrl is missing'))
  }

  return new Promise((resolve, reject) => {
    if (window.Paytm?.CheckoutJS) {
      resolve()
      return
    }

    const existing = document.querySelector('script[data-meeticket-paytm="1"]')
    if (existing) {
      if (existing.getAttribute('src') === checkoutJsUrl) {
        existing.addEventListener('load', () => resolve(), { once: true })
        existing.addEventListener('error', () => reject(new Error('Failed to load Paytm checkout script')), {
          once: true,
        })
        return
      }
      existing.remove()
    }

    const script = document.createElement('script')
    script.type = 'application/javascript'
    script.src = checkoutJsUrl
    script.crossOrigin = 'anonymous'
    script.dataset.meeticketPaytm = '1'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load Paytm checkout script'))
    document.body.appendChild(script)
  })
}

function notifyParent(eventName, data) {
  if (window.parent === window) return
  window.parent.postMessage({ source: PAYTM_MESSAGE_SOURCE, eventName, data }, window.location.origin)
}

function setImportant(node, styles) {
  if (!node) return
  for (const [key, value] of Object.entries(styles)) {
    node.style.setProperty(key, value, 'important')
  }
}

function containPaytmCheckout(host) {
  if (!host) return
  const overlay = document.getElementById(PAYTM_CHECKOUT_ROOT_ID)
  if (!overlay) return

  if (overlay.parentElement !== host) {
    host.appendChild(overlay)
  }

  setImportant(overlay, {
    position: 'relative',
    inset: 'auto',
    top: 'auto',
    right: 'auto',
    bottom: 'auto',
    left: 'auto',
    width: '100%',
    height: 'auto',
    'max-width': '100%',
    'max-height': 'none',
    'min-height': '100%',
    'z-index': '1',
    background: 'transparent',
    overflow: 'visible',
  })

  const app = overlay.querySelector('#paytm-app')
  setImportant(app, {
    width: '100%',
    'max-width': '100%',
    height: 'auto',
    'max-height': 'none',
    'min-height': '100%',
  })
}

function watchPaytmCheckout(host) {
  containPaytmCheckout(host)
  const observer = new MutationObserver(() => containPaytmCheckout(host))
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['style', 'class'],
  })
  const timer = window.setInterval(() => containPaytmCheckout(host), 250)
  return () => {
    observer.disconnect()
    window.clearInterval(timer)
  }
}

export function closePaytmCheckout() {
  try {
    containCleanup?.()
  } catch {
    /* ignore observer cleanup errors */
  }
  containCleanup = null
  try {
    window.Paytm?.CheckoutJS?.close?.()
  } catch {
    /* ignore close errors during unmount */
  }
}

/**
 * Invoke Paytm CheckoutJS using initiate `pgdata` fields.
 * Optional `onMerchant(eventName, data)` for same-window flows (Bus Pass Web).
 * Journey iframe checkout passes `containInPage: false` so Paytm uses `root: ''`.
 */
export async function invokePaytmCheckout({
  orderId,
  txnToken,
  amount,
  checkoutJsUrl,
  tokenType = 'TXN_TOKEN',
  onMerchant,
  root = PAYTM_CHECKOUT_HOST,
  containInPage = true,
}) {
  if (!orderId || !txnToken || amount == null || !checkoutJsUrl) {
    throw new Error('Paytm checkout is missing orderId, txnToken, amount, or checkoutJsUrl')
  }

  let rootNode = null
  if (containInPage) {
    rootNode =
      typeof root === 'string' ? document.querySelector(root) : root instanceof HTMLElement ? root : null
    if (!rootNode) {
      throw new Error('Paytm checkout container is missing')
    }
  }

  await loadPaytmCheckoutScript(checkoutJsUrl)

  if (!window.Paytm?.CheckoutJS) {
    throw new Error('Paytm CheckoutJS is not available')
  }

  const config = {
    root: containInPage ? rootNode : '',
    flow: 'DEFAULT',
    data: {
      orderId: String(orderId),
      token: String(txnToken),
      tokenType: String(tokenType || 'TXN_TOKEN'),
      amount: String(amount),
    },
    handler: {
      notifyMerchant(eventName, data) {
        try {
          onMerchant?.(eventName, data)
        } catch {
          /* merchant handler errors must not break CheckoutJS */
        }
        notifyParent(eventName, data)
      },
    },
  }

  if (containInPage) {
    containCleanup?.()
    containCleanup = watchPaytmCheckout(rootNode)
  }

  await new Promise((resolve, reject) => {
    window.Paytm.CheckoutJS.onLoad(() => {
      window.Paytm.CheckoutJS.init(config)
        .then(() => window.Paytm.CheckoutJS.invoke())
        .then(() => {
          if (containInPage) containPaytmCheckout(rootNode)
          resolve()
        })
        .catch(reject)
    })
  })
}

export function isPaytmParentMessage(event) {
  return (
    event?.origin === window.location.origin &&
    event?.data?.source === PAYTM_MESSAGE_SOURCE &&
    typeof event.data.eventName === 'string'
  )
}

export const PAYTM_SUCCESS_EVENTS = new Set(['PAYMENT_SUCCESS', 'TXN_SUCCESS', 'SUCCESS', 'CALLBACK_RECEIVED'])
export const PAYTM_FAILURE_EVENTS = new Set(['PAYMENT_FAILED', 'PAYMENT_FAILURE', 'TXN_FAILURE', 'FAILED'])
export const PAYTM_CLOSED_EVENTS = new Set(['APP_CLOSED', 'CLOSE'])
