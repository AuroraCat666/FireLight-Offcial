import {useState, useEffect} from'react';
import {settings as settingsApi} from'../api';
import {useUI} from'../components/UIProvider.jsx';

export default function AdminSMTP() {
 const {toast} = useUI();
 const [config, setConfig] = useState({
 smtp_host:'',
 smtp_port:'587',
 smtp_user:'',
 smtp_pass:'',
 smtp_secure: false,
 smtp_from:'',
});
 const [loading, setLoading] = useState(true);
 const [saving, setSaving] = useState(false);
 const [testStatus, setTestStatus] = useState(null);
 const [testEmail, setTestEmail] = useState('');

 useEffect(() => {
 settingsApi.smtp()
 .then(({data}) => {
 setConfig(prev => ({
 ...prev,
 ...data.config,
 smtp_port: data.config.smtp_port ||'587',
 smtp_secure: data.config.smtp_secure ==='true'|| data.config.smtp_secure === true,
}));
})
 .catch(() => toast.error('加载配置失败'))
 .finally(() => setLoading(false));
}, []);

 const handleSave = async (e) => {
 e.preventDefault();
 setSaving(true);
 try {
 await settingsApi.saveSmtp(config);
 toast.success('SMTP 配置已保存');
} catch (err) {
 toast.error(err.response?.data?.error ||'保存失败');
} finally {
 setSaving(false);
}
};

 const sendTest = async () => {
 const to = testEmail.trim() || config.smtp_user;
 if (!to || !to.includes('@')) {
 toast.error('请输入有效的测试收件邮箱');
 return;
}
 setTestStatus('sending');
 try {
 const {data} = await settingsApi.testSmtp({to});
 setTestStatus('success');
 toast.success(`测试邮件发送成功 (${data.mode ==='smtp'?'SMTP':'日志模式'})`);
} catch (err) {
 setTestStatus('error');
 toast.error(err.response?.data?.error ||'测试发送失败');
}
};

 if (loading) {
 return <div className="text-center py-12 text-ink-500">加载中...</div>;
}

 return (
 <div>
 <div className="mb-6">
 <h1 className="text-2xl font-bold text-ink-900">SMTP 设置</h1>
 <p className="text-sm text-ink-500 mt-1">配置邮件发送服务，用于注册验证码和找回密码</p>
 </div>

 <form onSubmit={handleSave} className="card p-6 max-w-2xl space-y-5">
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">SMTP 服务器 *</label>
 <input
 type="text"
 className="input-field"
 placeholder="如：smtp.qq.com"
 value={config.smtp_host}
 onChange={e => setConfig({...config, smtp_host: e.target.value})}
 />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">端口</label>
 <input
 type="number"
 className="input-field"
 placeholder="587"
 value={config.smtp_port}
 onChange={e => setConfig({...config, smtp_port: e.target.value})}
 />
 </div>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">发件邮箱账号 *</label>
 <input
 type="text"
 className="input-field"
 placeholder="如：1234567890@qq.com"
 value={config.smtp_user}
 onChange={e => setConfig({...config, smtp_user: e.target.value})}
 />
 </div>
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">授权码 / 密码 *</label>
 <input
 type="password"
 className="input-field"
 placeholder="邮箱 SMTP 授权码"
 value={config.smtp_pass}
 onChange={e => setConfig({...config, smtp_pass: e.target.value})}
 />
 </div>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
 <div>
 <label className="block text-sm font-medium text-ink-700 mb-1.5">发件人名称 / 地址</label>
 <input
 type="text"
 className="input-field"
 placeholder="如：FireLight <noreply@firelight.com>"
 value={config.smtp_from}
 onChange={e => setConfig({...config, smtp_from: e.target.value})}
 />
 </div>
 <div className="flex items-end pb-1">
 <label className="flex items-center gap-2 cursor-pointer">
 <input
 type="checkbox"
 className="w-4 h-4 rounded accent-neon-blue"
 checked={config.smtp_secure}
 onChange={e => setConfig({...config, smtp_secure: e.target.checked})}
 />
 <span className="text-sm text-ink-700">使用 SSL/TLS 加密连接（端口 465 时勾选）</span>
 </label>
 </div>
 </div>

 <div className="pt-2 flex items-end gap-3">
 <div className="flex-1">
 <label className="block text-sm font-medium text-ink-700 mb-1.5">测试收件邮箱</label>
 <input
 type="email"
 className="input-field"
 placeholder={config.smtp_user ||'test@qq.com'}
 value={testEmail}
 onChange={e => setTestEmail(e.target.value)}
 />
 </div>
 <button
 type="button"
 onClick={sendTest}
 disabled={testStatus ==='sending'}
 className="btn-ghost flex items-center gap-1.5 whitespace-nowrap"
 >
 <svg className="w-4 h-4"fill="none"stroke="currentColor"viewBox="0 0 24 24">
 <path strokeLinecap="round"strokeLinejoin="round"strokeWidth={1.5} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
 </svg>
 {testStatus ==='sending'?'发送中...':'发送测试邮件'}
 </button>
 </div>

  {testStatus ==='log'&& (
  <div className="px-4 py-3 rounded-xl bg-yellow-50 text-yellow-700 text-sm">
  当前未配置有效 SMTP，验证码将以日志模式输出到后端控制台。请填写上方配置后再次测试。
  </div>
)}

  <div className="pt-2">
  <button type="submit" disabled={saving} className="btn-primary">
  {saving ?'保存中...':'保存配置'}
  </button>
  </div>
  </form>
 </div>
);
}
