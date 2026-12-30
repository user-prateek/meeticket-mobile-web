import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  fetchExhibitionTickets,
  formatExhibitionBookedAt,
  formatInr,
  isExhibitionTicketExpired,
  ticketsLabel,
} from '../../api/exhibition'
import { EXHIBITION_ROOT, exhibitionSuccessPath } from '../../lib/exhibitionPaths'
import { resolveEntryUserId } from '../../lib/userContext'
import { useAppNavigate } from '../../hooks/useAppNavigate'
import { useAppSession } from '../../hooks/useAppSession'
import meeTicketLogo from '../../assets/brands/meeticket.png'
import { ExhibitionTentIcon, TicketIcon } from './icons'
import './ExhibitionPage.css'

function ticketStatusBadge(ticket) {
  if (isExhibitionTicketExpired(ticket)) return { label: 'EXPIRED', tone: 'expired' }
  const status = String(ticket?.status || '').toUpperCase()
  if (status === 'FAILED' || status === 'CANCELLED' || status === 'USED') {
    return { label: status, tone: 'expired' }
  }
  if (status === 'PENDING') return { label: 'PENDING', tone: 'pending' }
  return { label: 'ACTIVE', tone: 'active' }
}

export function ExhibitionTicketsPage() {
  const navigate = useAppNavigate()
  const [params] = useSearchParams()
  const { user } = useAppSession()
  const mobile = String(params.get('mobile') || user?.mobile || '').replace(/\D/g, '')
  const userId = resolveEntryUserId(user?.userId)
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const ctrl = new AbortController()
    fetchExhibitionTickets({ mobile, userId, signal: ctrl.signal })
      .then((list) => {
        if (!active) return
        setTickets(Array.isArray(list) ? list : [])
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return
        setError(err?.message || 'Could not load exhibition tickets.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      ctrl.abort()
    }
  }, [mobile, userId])

  function openTicket(ticket) {
    const id = ticket.orderId || ticket.bookingId
    if (!id) return
    navigate(exhibitionSuccessPath(id))
  }

  return (
    <div className="ex-list">
      <header className="ex__header">
        <span className="ex__brand">
          <img src={meeTicketLogo} alt="MeeTicket" className="ex__brand-logo" />
        </span>
        <h1 className="ex__title">Exhibition Tickets</h1>
        <button
          type="button"
          className="ex__tickets-btn"
          onClick={() => navigate(-1)}
        >
          <TicketIcon size={16} color="#fff" />
          <span>Book ticket</span>
        </button>
      </header>

      <main className="ex-list__body">
        {loading ? (
          <p className="ex-list__state" role="status">
            Loading tickets…
          </p>
        ) : error ? (
          <p className="ex-list__state ex-list__state--error" role="alert">
            {error}
          </p>
        ) : tickets.length === 0 ? (
          <div className="ex-list__empty">
            <div className="ex-list__avatar">
              <ExhibitionTentIcon size={26} />
            </div>
            <p className="ex-list__empty-title">No exhibition tickets yet</p>
            <p className="ex-list__empty-sub">
              Your booked exhibition entry passes will appear here.
            </p>
            <button
              type="button"
              className="ex-list__book-btn"
              onClick={() => navigate(EXHIBITION_ROOT)}
            >
              Book Tickets
            </button>
          </div>
        ) : (
          <ul className="ex-list__cards">
            {tickets.map((ticket) => {
              const badge = ticketStatusBadge(ticket)
              const bookedAt = formatExhibitionBookedAt(ticket.createdAt)
              return (
                <li key={ticket.orderId || ticket.bookingId} className="ex-list__card">
                  <div className="ex-list__card-top">
                    <div className="ex-list__avatar" aria-hidden="true">
                      <ExhibitionTentIcon size={24} />
                    </div>
                    <div className="ex-list__meta">
                      <h2 className="ex-list__card-title">Exhibition Ticket</h2>
                      <p className="ex-list__booking-id">
                        Booking ID: {ticket.bookingId || ticket.orderId}
                      </p>
                    </div>
                    <span className={`ex-list__badge ex-list__badge--${badge.tone}`}>
                      {badge.label}
                    </span>
                  </div>

                  <hr className="ex-list__rule" />

                  <div className="ex-list__card-bottom">
                    <div className="ex-list__summary">
                      {bookedAt ? <p className="ex-list__booked-at">Booked: {bookedAt}</p> : null}
                      <p className="ex-list__fare">
                        {ticketsLabel(ticket.tickets)} • {formatInr(ticket.amount)}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="ex-list__view-btn"
                      onClick={() => openTicket(ticket)}
                    >
                      View Ticket
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </main>
    </div>
  )
}
