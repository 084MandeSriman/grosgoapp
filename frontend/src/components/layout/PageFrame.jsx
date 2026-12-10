import { AnimatePresence, motion } from "motion/react";
import { useLocation, useNavigationType } from "react-router-dom";
import { EASE } from "../../utils/helpers.js";

/* pages slide in from the right when you go forward and from the left when you go back */
const variants = {
  enter: (d) => ({ opacity: 0, x: 22 * d }),
  center: { opacity: 1, x: 0 },
  exit: (d) => ({ opacity: 0, x: -22 * d }),
};

export default function PageFrame({ children }) {
  const location = useLocation();
  const navType = useNavigationType();
  const dir = navType === "POP" ? -1 : 1;
  return (
<AnimatePresence mode="wait" custom={dir}>      <motion.main
        key={location.pathname}
        custom={dir}
        className="page-frame"
        variants={variants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: 0.3, ease: EASE }}
      >
        {children}
      </motion.main>
    </AnimatePresence>
  );
}
