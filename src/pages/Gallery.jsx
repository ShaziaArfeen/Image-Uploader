import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, UploadCloud, Image as ImageIcon, Database } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Gallery() {
  const { user, token } = useAuth();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storageMode, setStorageMode] = useState('');
  const [filterMine, setFilterMine] = useState(false);

  useEffect(() => {
    fetchPosts();
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setStorageMode(d.storageMode))
      .catch(() => {});
  }, []);

  async function fetchPosts() {
    try {
      const res = await fetch('/api/posts');
      const data = await res.json();
      setPosts(data.posts || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(postId) {
    if (!window.confirm('Delete this image permanently?')) return;
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p._id !== postId));
      } else {
        const data = await res.json();
        alert(data.error || 'Could not delete image.');
      }
    } catch {
      alert('Network error while deleting.');
    }
  }

  const displayedPosts = filterMine && user ? posts.filter((p) => p.userId === user.id) : posts;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-8 flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Community Image Gallery</h1>
          <p className="mt-1 text-sm text-slate-400">
            Full-stack React + Express + JWT Auth hosted seamlessly on Vercel.
          </p>
          {storageMode && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <Database className="h-3.5 w-3.5" />
              <span>Backend Mode: {storageMode}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user && (
            <button
              onClick={() => setFilterMine(!filterMine)}
              className={`rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
                filterMine
                  ? 'border-indigo-500 bg-indigo-600/20 text-indigo-300'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {filterMine ? 'Showing My Uploads' : 'My Uploads Only'}
            </button>
          )}
          <Link
            to={user ? '/upload' : '/login'}
            className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
          >
            <UploadCloud className="h-4 w-4" />
            <span>{user ? 'Upload Photo' : 'Login to Upload'}</span>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 animate-pulse rounded-2xl bg-slate-900" />
          ))}
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 py-20 text-center">
          <ImageIcon className="mb-3 h-12 w-12 text-slate-600" />
          <h3 className="text-lg font-semibold text-slate-300">No images found</h3>
          <p className="mt-1 text-sm text-slate-500">
            {filterMine ? 'You have not uploaded any images yet.' : 'Be the first to upload an image!'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayedPosts.map((post) => (
            <div
              key={post._id}
              className="group overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 transition hover:border-slate-700"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                <img
                  src={post.imageUrl}
                  alt={post.title}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                {user && user.id === post.userId && (
                  <button
                    onClick={() => handleDelete(post._id)}
                    title="Delete Image"
                    className="absolute right-3 top-3 rounded-lg bg-slate-950/80 p-2 text-rose-400 opacity-0 backdrop-blur transition hover:bg-rose-600 hover:text-white group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="p-4">
                <h2 className="truncate text-lg font-semibold text-white">{post.title}</h2>
                {post.caption && (
                  <p className="mt-1 line-clamp-2 text-sm text-slate-400">{post.caption}</p>
                )}
                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-500">
                  <span>By {post.authorName}</span>
                  <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
