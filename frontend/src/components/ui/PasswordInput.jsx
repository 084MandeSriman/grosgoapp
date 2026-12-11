import { useLayoutEffect, useRef } from "react";

export default function PasswordInput({ show, value, ...props }) {
  const input = useRef(null);
  const mask = useRef(null);
  const sync = (event) => {
    if (mask.current) mask.current.scrollLeft = event.currentTarget.scrollLeft;
  };

  useLayoutEffect(() => { sync({ currentTarget: input.current }); }, [value, show]);

  return (
    <span className="al-password-input">
      <input ref={input} {...props} type={show ? "text" : "password"} value={value}
        className={!show && value ? "al-password-hidden" : undefined}
        onScroll={sync} onSelect={sync} />
      {!show && value && <span ref={mask} className="al-password-mask" aria-hidden="true">{"*".repeat(value.length)}</span>}
    </span>
  );
}
