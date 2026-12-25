import { useEffect, useRef, useState } from 'react';
import { play } from './fx.js';

const QUICK = ['Your turn!', 'Wait…', 'I need help', 'Nice one! 🎉', 'Say that again?'];

export default function Chat({ socket, seat, names, send }) {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState('');
  const openRef = useRef(open);
  const lastId = useRef(null);
  const end = useRef();
  openRef.current = open;

  useEffect(() => {
    const got = (messages) => {
      const last = messages.at(-1);
      setList(messages);
      if (last && last.id !== lastId.current && last.seat !== seat) {
        play('chat');
        if (!openRef.current) setUnread((n) => n + 1);
      }
      lastId.current = last?.id || '';
    };
    socket.on('chat', got);
    return () => socket.off('chat', got);
  }, [seat]);
  useEffect(() => { if (open) { setUnread(0); end.current?.scrollIntoView(); } }, [open, list]);

  const say = async (value) => {
    if (!value.trim()) return;
    const res = await send('chat', { text: value });
    if (!res.error) setText('');
  };

  return (
    <>
      <button className="fab" onClick={() => setOpen(!open)} aria-label="Chat">{open ? '✕' : '💬'}{unread > 0 && !open && <i>{unread}</i>}</button>
      {open && (
        <div className="chat card">
          <div className="log">
            {!list.length && <p className="muted">Say hello to your partner.</p>}
            {list.map((m) => <p key={m.id} className={m.seat === seat ? 'me' : ''}><small>{names[m.seat]}</small>{m.text}</p>)}
            <span ref={end} />
          </div>
          <div className="quick">{QUICK.map((q) => <button key={q} className="ghost" onClick={() => say(q)}>{q}</button>)}</div>
          <form onSubmit={(e) => { e.preventDefault(); say(text); }}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Message" enterKeyHint="send" />
          </form>
        </div>
      )}
    </>
  );
}
