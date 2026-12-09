import {useState, useEffect} from'react';
import {settings as settingsApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';

export default function AdminTicketAutoReply() {
 const {toast} = useUI();
 const [enabled, setEnabled] = useState(false);
 const [content, setContent] = useState('');
 const [loading, setLoading] = useState(true);
 const [saving, setSaving] = useState(false);

 useEffect(() => {
 settingsApi.ticketAutoReply()
 .then(({data}) => {
 setEnabled(data.enabled);
 setContent(data.content ||'');
})
 .catch((err) => {
 toast.error(err.response?.data?.error ||'加载配置失败');
})
 .finally(() => setLoading(false));
}, []);

 const handleSave = async () => {
 setSaving(true);
 try {
 await settingsApi.saveTicketAutoReply({enabled, content: content.trim()});
 toast.success('保存成功');
} catch (err) {
 toast.error(err.response?.data?.error ||'保存失败');
} finally {
 setSaving(false);
}
};

 if (loading) {
 return (
 <div className="flex items-center justify-center h-64">
 <div className="w-8 h-8 border-2 border-neon-blue border-t-transparent rounded-full animate-spin"/>
 </div>
);
}

 return (
 <div className="max-w-3xl">
 <h1 className="text-2xl font-bold text-ink-900 mb-6">工单自动回复设置</h1>

 <div className="card p-6 space-y-6">
 {/* Enable / Disable */}
 <div className="flex items-center justify-between">
 <div>
 <h2 className="text-lg font-semibold text-ink-900">启用自动回复</h2>
 <p className="text-sm text-ink-500 mt-1">
 开启后，用户提交新工单时将自动收到预设回复内容，无需人工介入
 </p>
 </div>
 <button
 onClick={() => setEnabled(!enabled)}
 className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
 enabled ?'bg-neon-blue':'bg-ink-300'
}`}
 >
 <span
 className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
 enabled ?'translate-x-6':'translate-x-1'
}`}
 />
 </button>
 </div>

 {/* Reply Content */}
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-2">
 自动回复内容
 </label>
 <textarea
 value={content}
 onChange={(e) => setContent(e.target.value)}
 rows={6}
 className="input-field w-full resize-none"
 placeholder="请输入用户提交工单后自动回复的内容..."
 disabled={!enabled}
 />
 <p className="text-xs text-ink-400 mt-2">
 提示：自动回复不会触发站内信和邮件通知，仅在对话页面显示
 </p>
 </div>

 {/* Save Button */}
 <div className="flex justify-end">
 <button
 onClick={handleSave}
 disabled={saving}
 className="btn-primary inline-flex items-center gap-2"
 >
 {saving ? (
 <>
 <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"/>
 保存中...
 </>
) : (
 <>
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={2} d="M5 13l4 4L19 7"/>
 </svg>
 保存设置
 </>
)}
 </button>
 </div>
 </div>
 </div>
);
}
