import {Link} from'react-router-dom';
import Icon from'../components/Icon.jsx';

const sections = [
 {title:'1. 协议总则', body:'本《用户协议》（以下简称"协议"）是您与 FireLight 音游赛事平台（以下简称"平台"）之间就注册、登录及使用平台服务所订立的协议。您在注册、登录或使用平台服务前，应仔细阅读并充分理解本协议全部内容。您勾选"同意用户协议"或实际使用平台服务，即视为您已阅读并同意本协议全部条款。'},
 {title:'2. 账号注册与使用', body:'您应使用本人真实、有效的 QQ 邮箱进行注册，并妥善保管账号与密码。账号仅限本人使用，不得转让、出借或售卖。您应对以该账号名义进行的一切操作负全部责任。如发现账号被盗用或存在安全隐患，应立即通知平台。'},
 {title:'3. 用户行为规范', body:'您承诺在使用平台服务时遵守国家法律法规及社会公序良俗，不得利用平台从事下列行为：发布违法、低俗、虚假或侵权信息；恶意攻击、辱骂、骚扰他人；伪造成绩、上传虚假或不实数据；滥用报名、点赞、工单等功能干扰平台正常运行；未经授权爬取、复制平台数据；其他损害平台或第三方合法权益的行为。'},
 {title:'4. 赛事参与规则', body:'参与平台赛事即表示您认可赛事主办方发布的各项规则。您应如实提交参赛信息与成绩数据，并对所提交内容的真实性负责。平台及赛事主办方有权依据规则对虚假、违规参赛行为进行处理，包括但不限于取消成绩、取消资格、封禁账号。'},
 {title:'5. 内容与服务', body:'平台为用户提供赛事信息、成绩查询、报名、作品提交、站内消息、工单等线上服务。平台有权根据运营需要对服务内容进行更新、调整或终止，并尽可能提前通知。平台不保证服务不受中断或绝对无误，但因不可抗力、系统维护、网络故障等原因导致的服务中断，平台不承担违约责任。'},
 {title:'6. 知识产权', body:'平台上的文字、图片、界面设计、商标、数据等，其知识产权归平台或相应权利人所有，未经书面许可不得擅自使用。用户上传到平台的原创内容，其知识产权归用户所有；用户授予平台在提供服务所需范围内对该内容的使用、展示和存储权利。'},
 {title:'7. 账号管理与处理', body:'平台有权对违反本协议或法律法规的用户采取警示、限制功能、封禁账号、删除内容等措施。账号封禁后，用户将无法登录及使用平台服务。情节严重的，平台保留向有关主管部门报告的权利。'},
 {title:'8. 协议变更', body:'平台有权根据业务发展需要修改本协议。协议变更后，平台将通过站内公告或消息等合理方式通知您。您在协议变更后继续使用平台服务，即视为接受修改后的协议。'},
 {title:'9. 法律适用与争议解决', body:'本协议的订立、执行与解释均适用中华人民共和国法律。因本协议产生的争议，双方应友好协商解决；协商不成的，任何一方均可向平台运营方所在地有管辖权的人民法院提起诉讼。'},
 {title:'10. 联系方式', body:'如您对本协议有任何疑问，欢迎通过平台的工单系统或站内消息与我们联系，我们将在合理时间内予以回复。'},
];

export default function Terms() {
 return (
 <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 relative z-10">
  <div className="mb-6 flex items-center justify-between">
    <Link to="/" className="btn-ghost text-sm"><Icon name="back" className="w-4 h-4" strokeWidth={2} />返回首页</Link>
    <Link to="/register" className="btn-soft">去注册</Link>
  </div>
  <article className="panel p-7 sm:p-10 animate-slide-up">
    <header className="pb-6 mb-7 border-b border-white/55">
      <span className="eyebrow">Legal</span>
      <h1 className="mt-3 text-3xl font-extrabold text-ink-900">FireLight 用户协议</h1>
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
