import {useEffect, useState, useRef} from'react';
import {useParams, useNavigate, Link} from'react-router-dom';
import {rounds as roundApi, submissions as submissionApi, registrations as regApi, stats as statsApi} from'../api';

export default function UploadScore() {
 const {roundId} = useParams();
 const navigate = useNavigate();
 const fileRef = useRef(null);

 const [round, setRound] = useState(null);
 const [loading, setLoading] = useState(true);
 const [registered, setRegistered] = useState(false);
 const [eliminated, setEliminated] = useState(false);

 const [files, setFiles] = useState([]);
 const [previews, setPreviews] = useState([]);
 const [scores, setScores] = useState([]);
 const [videoUrl, setVideoUrl] = useState('');
 const [uploadProgress, setUploadProgress] = useState(0);
 const [submitting, setSubmitting] = useState(false);
 const [error, setError] = useState('');
 const [success, setSuccess] = useState(false);

useEffect(() => {
  roundApi.get(roundId)
  .then(async (roundRes) => {
  setRound(roundRes.data.round);
  const tid = roundRes.data.round.tournament_id;
  const requiredCount = roundRes.data.round.image_count || 1;
  setScores(new Array(requiredCount).fill(''));
  try {
  const regRes = await regApi.check(tid);
  setRegistered(regRes.data.registered);
} catch {}
  // Check promotion status
  let u = null;
  try {
  u = JSON.parse(localStorage.getItem('firelight_user') ||'null');
} catch {}
  if (u) {
  try {
  const promoRes = await statsApi.promotion(roundId, u.id);
  if (promoRes.data.status ==='eliminated') {
  setEliminated(true);
}
} catch {}
}
}).catch(() => {})
  .finally(() => setLoading(false));
}, [roundId]);

  const requiredCount = round?.image_count || 1;

  // Track object URLs so they can be revoked when no longer needed
  const previewUrlsRef = useRef([]);
  useEffect(() => {
  const urls = previewUrlsRef.current;
  return () => urls.forEach(url => URL.revokeObjectURL(url));
}, []);

  const revokeAllPreviews = () => {
  previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
  previewUrlsRef.current = [];
};

  // Compress images client-side (max edge 1920px, JPEG q0.85) to speed up upload
  const MAX_EDGE = 1920;
  const compressImage = (file) => new Promise((resolve) => {
  const reader = new FileReader();
  reader.onload = (e) => {
  const img = new Image();
  img.onload = () => {
  let {width, height} = img;
  if (width > MAX_EDGE || height > MAX_EDGE) {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  width = Math.round(width * scale);
  height = Math.round(height * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(img, 0, 0, width, height);
  canvas.toBlob((blob) => {
  if (blob && blob.size < file.size) {
  resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {type:'image/jpeg'}));
  } else {
  resolve(file);
  }
  }, 'image/jpeg', 0.85);
  };
  img.onerror = () => resolve(file);
  img.src = e.target.result;
  };
  reader.onerror = () => resolve(file);
  reader.readAsDataURL(file);
  });

  const onFileChange = async (e) => {
  const selected = Array.from(e.target.files);
  if (selected.length === 0) return;

  const remaining = 6 - files.length;
  if (selected.length > remaining) {
  setError(`最多上传6张图片，还可添加 ${remaining} 张`);
  return;
}

  for (const f of selected) {
  if (!/^image\//.test(f.type)) {
  setError('所有文件必须是图片格式');
  return;
}
  if (f.size > 10 * 1024 * 1024) {
  setError(`图片 ${f.name} 超过10MB限制`);
  return;
}
}

  setError('');
  const processed = await Promise.all(selected.map(compressImage));
  const newFiles = [...files, ...processed];
  setFiles(newFiles);
  revokeAllPreviews();
  const urls = newFiles.map(f => URL.createObjectURL(f));
  previewUrlsRef.current = urls;
  setPreviews(urls);
};

  const removeFile = (idx) => {
  const newFiles = files.filter((_, i) => i !== idx);
  setFiles(newFiles);
  revokeAllPreviews();
  const urls = newFiles.map(f => URL.createObjectURL(f));
  previewUrlsRef.current = urls;
  setPreviews(urls);
};

 const setScoreAt = (idx, val) => {
 setScores(prev => {
 const next = [...prev];
 next[idx] = val;
 return next;
});
};

 const submit = async (e) => {
 e.preventDefault();
 if (files.length !== requiredCount) {
 setError(`本赛次要求上传 ${requiredCount} 张图片，当前选择了 ${files.length} 张`);
 return;
}
 const emptyScores = scores.filter(s => !s || !s.trim());
 if (emptyScores.length > 0) {
 setError(`请填写所有成绩（共 ${requiredCount} 项）`);
 return;
}
  // Validate scores: must be number, 0-1000000 (inclusive)
  for (let i = 0; i < scores.length; i++) {
  const raw = scores[i].trim();
  const num = Number(raw);
  if (raw ===''|| isNaN(num) || !/^\d+(\.\d+)?$/.test(raw)) {
  setError(`第 ${i + 1} 项成绩必须是数字`);
  return;
 }
  if (!(num >= 0 && num <= 1000000)) {
  setError(`第 ${i + 1} 项成绩必须在 0 - 1,000,000 之间（含边界）`);
  return;
 }
 }
 setError('');
 setSubmitting(true);
 setUploadProgress(0);

 const fd = new FormData();
 files.forEach(f => fd.append('images', f));
 fd.append('round_id', roundId);
 fd.append('self_reported_scores', JSON.stringify(scores));
 if (videoUrl) fd.append('video_url', videoUrl);

 try {
 await submissionApi.upload(fd, setUploadProgress);
 setSuccess(true);
 setTimeout(() => navigate(`/tournament/${round.tournament_id}`), 1500);
} catch (err) {
 setError(err.response?.data?.error ||'上传失败');
} finally {
 setSubmitting(false);
}
};

  if (loading) return <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-20 text-center text-ink-500 animate-fade-in">加载中...</div>;
  if (!round) return <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-20 text-center text-ink-500 animate-fade-in">赛次不存在</div>;

  if (success) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-20 relative z-10 animate-fade-in">
        <div className="glass-strong rounded-2xl max-w-md mx-auto p-10 text-center animate-pop-in">
          <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
            <svg className="w-10 h-10 text-emerald-600"fill="none"stroke="currentColor"viewBox="0 0 24 24">
              <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M5 13l4 4L19 7"/>
            </svg>
          </div>
          <h2 className="text-xl font-bold text-ink-900 mb-2">提交成功！</h2>
          <p className="text-ink-500 text-sm">等待管理员审核，正在跳转到赛事详情...</p>
        </div>
      </div>
    );
  }

  if (!registered) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-20 relative z-10 animate-fade-in">
        <div className="glass-strong rounded-2xl max-w-md mx-auto p-10 text-center animate-pop-in">
          <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-amber-600"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
          </div>
          <h2 className="text-xl font-bold text-ink-900 mb-2">尚未报名</h2>
          <p className="text-ink-500 text-sm mb-5">需要先报名比赛才能提交成绩</p>
          <Link to={`/tournament/${round.tournament_id}`} className="btn-primary">前往报名</Link>
        </div>
      </div>
    );
  }

  if (eliminated) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-20 relative z-10 animate-fade-in">
        <div className="glass-strong rounded-2xl max-w-md mx-auto p-10 text-center animate-pop-in">
          <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-500"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          </div>
          <h2 className="text-xl font-bold text-ink-900 mb-2">淘汰</h2>
          <p className="text-ink-500 text-sm mb-5">您未通过上一赛次的晋级线，无法参加本轮比赛</p>
          <Link to={`/tournament/${round.tournament_id}`} className="btn-primary">返回赛事</Link>
        </div>
      </div>
    );
  }

 return (
 <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-8 relative z-10 animate-fade-in">
 <div className="mb-4">
 <Link to={`/tournament/${round.tournament_id}`} className="text-sm text-ink-500 hover:text-neon-blue">
 ← 返回赛事
 </Link>
 </div>

 <h1 className="text-2xl font-bold mb-1 text-ink-900">上传成绩</h1>
 <p className="text-sm text-ink-500 mb-6">
 {round.tournament_name} / {round.name}
 </p>

 <form onSubmit={submit} className="card p-6 sm:p-8 space-y-6">
 {/* Image upload — multi */}
 <div>
 <div className="flex items-center justify-between mb-2">
 <label className="text-sm font-medium text-ink-700">成绩截图 *</label>
 <span className={`text-xs font-medium ${files.length === requiredCount ?'text-emerald-600':'text-amber-600'}`}>
 {files.length} / {requiredCount} 张
 </span>
 </div>
 <div
 onClick={() => files.length < 6 && fileRef.current?.click()}
 className={`border-2 border-dashed rounded-2xl p-4 text-center transition-colors ${
 files.length >= 6 ?'opacity-50 cursor-not-allowed border-ink-200':'cursor-pointer hover:border-neon-blue/50 border-ink-200'
}`}
 >
 {files.length < 6 && (
 <div className="py-4">
 <div className="w-10 h-10 rounded-xl bg-ink-100 flex items-center justify-center mx-auto mb-2">
 <svg className="w-5 h-5 text-ink-500"fill="none"stroke="currentColor"viewBox="0 0 24 24"><path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>
 </div>
 <p className="text-sm text-ink-700">点击添加图片</p>
 <p className="text-xs text-ink-500 mt-1">本赛次需要 {requiredCount} 张，已选 {files.length} 张</p>
 </div>
)}
 </div>
 <input ref={fileRef} type="file"accept="image/*"multiple onChange={onFileChange} className="hidden"/>

 {previews.length > 0 && (
 <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mt-3">
 {previews.map((src, i) => (
 <div key={i} className="relative group">
 <img src={src} alt={`preview-${i}`} className="w-full aspect-[4/3] object-contain rounded-xl border border-ink-200 bg-ink-100"/>
 <button
 type="button"
 onClick={() => removeFile(i)}
 className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-500 text-white text-xs flex items-center justify-center shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
 >
 ×
 </button>
 <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/50 text-white text-xs">第{i + 1}张</span>
 </div>
))}
 </div>
)}
 </div>

 {/* Progress bar */}
 {submitting && uploadProgress > 0 && (
 <div>
 <div className="flex items-center justify-between text-xs text-ink-500 mb-1">
 <span>上传中...</span>
 <span>{uploadProgress}%</span>
 </div>
 <div className="h-2 rounded-full bg-ink-100 overflow-hidden">
 <div
 className="h-full bg-gradient-to-r from-neon-blue to-neon-indigo transition-all duration-300"
 style={{width:`${uploadProgress}%`}}
 />
 </div>
 </div>
)}

 {/* Multi-score inputs */}
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">自报分数 *</label>
 <div className="space-y-3">
 {scores.map((val, i) => (
 <div key={i} className="flex items-center gap-3">
 <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-neon-blue to-neon-indigo text-white text-xs font-bold flex items-center justify-center shrink-0">
 {i + 1}
 </span>
 <input
 type="text"
 className="input-field"
 placeholder={`请输入第${['一','二','三','四','五','六'][i]}首歌的成绩`}
 value={val}
 onChange={(e) => setScoreAt(i, e.target.value)}
 required
 />
 </div>
))}
 </div>
 </div>

 {/* Video URL */}
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">游玩视频链接（可选）</label>
 <input
 type="url"
 className="input-field"
 placeholder="https://..."
 value={videoUrl}
 onChange={(e) => setVideoUrl(e.target.value)}
 />
 </div>

 {round.submit_requirement && (
 <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-100 text-sm text-amber-700">
 <strong>提交要求：</strong>{round.submit_requirement}
 </div>
)}

 {files.length > 0 && files.length !== requiredCount && (
 <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-100 text-sm text-amber-700">
 需要 {requiredCount} 张图片，当前已选 {files.length} 张，{files.length < requiredCount ?`还需 ${requiredCount - files.length} 张`:`多选了 ${files.length - requiredCount} 张`}
 </div>
)}

 {error && (
 <div className="px-4 py-2.5 rounded-xl bg-red-50 text-red-600 text-sm">{error}</div>
)}

 <button type="submit"disabled={submitting || files.length !== requiredCount} className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed">
 {submitting ?'提交中...':'提交成绩'}
 </button>
 </form>
 </div>
);
}
