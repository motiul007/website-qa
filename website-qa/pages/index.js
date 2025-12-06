"use client";
import { useState } from "react";

export default function Home() {
  const [url, setUrl] = useState("");
  const [question, setQuestion] = useState("");
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(false);

  const createTask = async () => {
    if (!url || !question) return;

    setLoading(true);
    const res = await fetch("http://localhost:4000/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, question }),
    });

    const data = await res.json();

    const interval = setInterval(async () => {
      const t = await fetch(`http://localhost:4000/tasks/${data.id}`).then(r => r.json());
      setTask(t);
      if (t.status === "completed") {
        clearInterval(interval);
        setLoading(false);
      }
    }, 2000);
  };

  const handleReset = () => {
    setUrl("");
    setQuestion("");
    setTask(null);
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-700 via-pink-600 to-orange-500 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white/20 backdrop-blur-xl rounded-3xl shadow-2xl p-10 border border-white/30">
        
        <h1 className="text-4xl font-extrabold text-white text-center mb-8 drop-shadow-lg">
          Ask a Website
        </h1>

        <div className="flex flex-col gap-6">
          <input
            className="w-full p-4 rounded-xl border border-white/30 bg-white/20 text-white placeholder-white/70 focus:ring-2 focus:ring-purple-400 outline-none transition"
            placeholder="Website URL"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />

          <input
            className="w-full p-4 rounded-xl border border-white/30 bg-white/20 text-white placeholder-white/70 focus:ring-2 focus:ring-purple-400 outline-none transition"
            placeholder="Your question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />

          <div className="flex gap-4">
            <button
              onClick={createTask}
              disabled={loading}
              className="flex-1 py-3 rounded-xl bg-white text-purple-700 font-bold text-lg shadow-lg hover:bg-gray-100 transition disabled:opacity-50"
            >
              {loading ? "Processing..." : "Submit"}
            </button>
            <button
              onClick={handleReset}
              className="py-3 px-6 rounded-xl bg-white text-red-600 font-bold text-lg shadow-lg hover:bg-gray-100 transition"
            >
              Reset
            </button>
          </div>
        </div>

        {task && (
          <div className="mt-10 bg-white/20 backdrop-blur-md rounded-2xl p-6 border border-white/30 shadow-inner animate-fadeIn">
            <h2 className="text-white text-2xl font-semibold mb-4">
              Status: <span className={`font-bold ${task.status === "completed" ? "text-green-400" : "text-yellow-300"}`}>{task.status}</span>
            </h2>
            {task.status === "completed" && (
              <p className="text-white text-lg bg-white/10 p-4 rounded-xl border border-white/20 shadow-inner">
                {task.answer}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
