import { BrowserRouter, Route, Routes } from "react-router-dom";
import { NoteEditor } from "./components/NoteEditor";
import { NoteList } from "./components/NoteList";
import { ThemeToggle } from "./components/ThemeToggle";
import { SignIn } from "./pages/SignIn";
import { Billing } from "./pages/Billing";

export default function App() {
  return (
    <BrowserRouter>
      <header className="topbar">
        <span className="brand">notes-hub</span>
        <ThemeToggle />
      </header>
      <Routes>
        <Route path="/" element={<NoteList />} />
        <Route path="/notes/:id" element={<NoteEditor />} />
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/billing" element={<Billing />} />
      </Routes>
    </BrowserRouter>
  );
}
