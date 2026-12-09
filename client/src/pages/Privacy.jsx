import {Link} from'react-router-dom';
import Icon from'../components/Icon.jsx';

const sections = [
 {title:'1. 隐私政策总述', body:'本《隐私政策》旨在说明 FireLight 音游赛事平台（以下简称"平台"）如何收集、使用、存储、共享和保护您的个人信息。我们深知个人信息对您的重要性，并将按照法律法规要求，采取安全措施保护您的个人信息安全。您勾选"同意隐私政策"即表示您已充分理解并同意本政策全部内容。'},
 {title:'2. 我们收集的信息', body:'在您使用平台服务的过程中，我们可能收集以下信息：（1）注册信息：您在注册时提供的 QQ 邮箱、昵称、密码（经加密存储）；（2）个人资料：您主动填写的头像、个人简介等信息；（3）赛事数据：您报名参赛、提交成绩、点赞等操作产生的记录；（4）设备与日志信息：访问时间、IP 地址、浏览器类型等基础日志信息，用于保障服务安全。'},
 {title:'3. 我们如何使用信息', body:'我们收集的信息主要用于：（1）为您提供注册、登录及赛事服务；（2）维护赛事成绩、排名与参赛记录的准确性；（3）向您发送与赛事相关的通知与站内消息；（4）保障账号安全，检测和防范欺诈、滥用等风险；（5）优化和改进平台功能与服务体验。'},
 {title:'4. 信息的存储与保护', body:'您的个人信息将被存储于受安全保护的服务器中。我们采取加密、访问控制、权限管理等技术和管理措施，防止信息被未经授权访问、泄露、篡改或损毁。您的密码经过不可逆加密处理，我们无法获取您的明文密码。我们将仅在为实现服务目的所必需的期限内保存您的个人信息，法律另有规定的除外。'},
 {title:'5. 信息的共享与披露', body:'我们不会向任何第三方出售您的个人信息。仅在以下情形下，我们可能共享或披露必要信息：（1）经您事先同意；（2）为向您提供服务所必需，向受严格保密义务约束的合作伙伴提供（如服务器托管方）；（3）依据法律法规或有权机关的要求；（4）用于维护平台、其他用户或公众的合法权益。'},
 {title:'6. 您的权利', body:'您对自己的个人信息享有以下权利：（1）查询权：登录后可在个人主页查看您的资料信息；（2）更正权：可随时在个人主页修改昵称、头像等资料；（3）删除权：如需删除账号或相关个人信息，可通过工单系统提出申请，我们将在核实后予以处理；（4）撤回同意：您可随时停止使用平台服务。'},
 {title:'7. 未成年人保护', body:'平台主要面向具有完全民事行为能力的用户。若您为未成年人，请在监护人指导下使用平台服务，并确保监护人已阅读并同意本隐私政策。若我们发现在未取得监护人同意的情况下收集了未成年人的个人信息，将尽快删除相关数据。'},
 {title:'8. Cookie 与本地存储', body:'为改善访问体验，平台可能会在您的浏览器中存储必要的数据（如登录凭证、界面偏好设置）。您可以通过浏览器设置管理或清除这些本地数据，但可能导致部分功能无法正常使用。'},
 {title:'9. 政策更新', body:'我们可能根据法律法规变化或业务调整适时更新本隐私政策。更新后的政策将通过平台公告等方式通知您。您在政策更新后继续使用平台服务，即视为接受更新后的政策。'},
 {title:'10. 联系我们', body:'如您对本隐私政策或个人信息保护有任何疑问、意见或建议，欢迎通过平台的工单系统或站内消息与我们联系，我们将尽快核实并回复。'},
];

export default function Privacy() {
 return (
 <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 relative z-10">
  <div className="mb-6 flex items-center justify-between">
    <Link to="/" className="btn-ghost text-sm"><Icon name="back" className="w-4 h-4" strokeWidth={2} />返回首页</Link>
    <Link to="/register" className="btn-soft">去注册</Link>
  </div>
  <article className="panel p-7 sm:p-10 animate-slide-up">
    <header className="pb-6 mb-7 border-b border-white/55">
      <span className="eyebrow">Legal</span>
      <h1 className="mt-3 text-3xl font-extrabold text-ink-900">FireLight 隐私政策</h1>
      <p className="mt-2 text-sm text-ink-500">更新日期：2026 年 8 月</p>
    </header>
    <div className="prose-legal space-y-7">
 {sections.map((s) => (
 <section key={s.title}>
 <h2 className="text-base font-semibold text-ink-900 mb-2">{s.title}</h2>
 <p className="text-sm leading-relaxed text-ink-600 whitespace-pre-wrap">{s.body}</p>
 </section>
 ))}
 </div>
  </article>
 </div>
);
}
