'use strict';
// Stable IDs let the same lesson be merged across browser profiles and backups.
const GitHubLesson=(()=>{
 const words=[
  ['issue','议题、问题','名词、动词',
   'We opened an issue to report a bug.','我们创建了一个议题来报告程序错误。',
   '在 GitHub 上，issue 可以用来跟踪问题、任务或建议。作动词时也可以表示发布，如 issue a statement（发表声明）。'],
  ['request','请求、申请','名词、动词',
   'She opened a pull request to fix the bug.','她发起了一个拉取请求来修复这个错误。',
   'pull request 常缩写为 PR，指提议合并代码更改。提交 PR 后仍需审查或决定是否合并。'],
  ['repository','仓库、存储库','名词',
   'Several projects are available in this repository.','这个仓库里有几个可供使用的项目。',
   'repository 常简写为 repo，完整的复数形式是 repositories。GitHub 仓库保存项目文件及其版本历史。'],
  ['project','项目、工程','名词',
   'We started a project to build a vocabulary app.','我们启动了一个项目，计划开发一款词汇学习应用。',
   'project 指要完成的工作。repository 指存放文件和版本历史的地方。一个项目可以使用多个仓库。'],
  ['discussion','讨论、商讨','名词',
   'We had a discussion about the new design.','我们讨论了新设计。',
   'conversation 泛指交谈，discussion 侧重围绕某个话题交换意见。动词 discuss 后直接接宾语，如 discuss the design。'],
  ['explore','探索、探究','动词',
   'Let’s explore a few more options.','我们再看看其他几种选择吧。',
   'explore 可以指探索地点，也可以指探究想法或方案。名词有 exploration（探索）和 explorer（探索者）。'],
  ['feed','动态信息流','名词、动词',
   'I checked my GitHub feed this morning.','今天早上我查看了 GitHub 上的动态。',
   '作名词时可以指信息流或饲料。作动词时可以表示喂养、输入。过去式和过去分词都是 fed。'],
  ['registry','注册目录、登记处','名词',
   'I found an MCP server in the registry.','我在注册目录里找到了一个 MCP 服务器。',
   'register 是登记、注册，registration 指注册过程，registry 在这里指可供查找条目的目录。']
 ];
 const phrases=[
  ['resolve an issue','解决问题','We resolved the issue by updating the app.','我们通过更新应用解决了这个问题。','resolve 指找到解决办法。对比 raise an issue（提出问题）。'],
  ['raise an issue','提出问题','May I raise an issue about privacy?','我可以提一个隐私方面的问题吗？','raise 在这里表示提出。issue 以元音音素开头，泛指一个问题时用 an issue，特指时可用 the issue。'],
  ['pull request','拉取请求','Please review my pull request.','请审查我的拉取请求。','常缩写为 PR。open a pull request 是发起请求，review a pull request 是审查请求。'],
  ['make a request','提出请求','You can make a request by email.','你可以通过电子邮件提出请求。','make a request for help 表示提出求助请求。作动词时也可以直接说 request help。'],
  ['private repository','私有仓库','I keep my notes in a private repository.','我把笔记保存在私有仓库中。','private 表示私有的。仓库主人可以授权其他人访问。'],
  ['public repository','公开仓库','Anyone can view a public repository.','任何人都可以查看公开仓库。','public 表示公开的。能查看代码并不代表有权修改原仓库。'],
  ['project management','项目管理','Good project management saves time.','良好的项目管理能节省时间。','project 作定语，说明管理的对象。动词表达是 manage a project。'],
  ['have a discussion','进行讨论','Let’s have a discussion about the next step.','我们讨论一下下一步吧。','have a discussion about something 表示就某事展开讨论。'],
  ['explore new ideas','探索新想法','The team met to explore new ideas.','团队开会探讨新想法。','explore 后面直接接宾语。GitHub 菜单中的 Explore 用于发现项目等内容，Marketplace 是应用市场。'],
  ['news feed','新闻动态、信息流','The article appeared in my news feed.','这篇文章出现在了我的信息流中。','feed 在这里指持续更新的信息流。GitHub 上的 Feed 可以理解为动态。'],
  ['MCP registry','MCP 注册目录','An MCP registry helps you discover MCP servers.','MCP 注册目录可以帮助你找到 MCP 服务器。','MCP 是 Model Context Protocol（模型上下文协议）的缩写。M 读作 /em/，所以这里用 an。GitHub Copilot 是 AI 编程助手，Codespaces 提供云端开发环境。'],
  ['home page','首页、主页','Click the logo to return to the home page.','点击标志返回首页。','Home 是常见的首页菜单名。home page 也可以写作 homepage。']
 ];
 const part=Object.fromEntries(words.map(([word,,pos])=>[word,pos]));
 const prefix='d87ed453-7a03-41ff-920f-60b470db13';
 function rows(){
  return [...words,...phrases].map(([caption,translation,...details],i)=>{
   const word=i<words.length;
   const [en,zh,note]=word?details.slice(1):details;
   return {uid:prefix+String(i).padStart(2,'0'),kind:word?'word':'phrase',caption,translation,
    tags:[],usage:en+'\n'+zh,memo:word?details[0]+' · '+note:note};
  });
 }
 const scenes=[
  {name:'个人数据库',english:'Personal Database',
   words:['project','discussion','repository','issue','request'],
   meanings:['项目','讨论','仓库','问题','请求'],zhWords:['项目','讨论','仓库','问题','请求'],
   en:'I started a project to build a personal database. During a discussion about backups, a teammate spotted an issue in the code. I opened a pull request in our private repository to fix it.',
   zh:'我启动了一个搭建个人数据库的项目。在讨论备份时，一位队友发现了代码里的一个问题。我在我们的私有仓库中发起了一个拉取请求来修复它。'},
  {name:'发现 AI 工具',english:'Finding AI Tools',
   words:['feed','explore','registry'],meanings:['信息流','探索','注册目录'],zhWords:['信息流','探索','注册目录'],
   en:'A post in my GitHub feed inspired me to explore new tools. I found an MCP server in the registry and tried it with GitHub Copilot in GitHub Codespaces.',
   zh:'GitHub 信息流里的一篇帖子启发我去探索新工具。我在注册目录里找到了一个 MCP 服务器，并在 GitHub Codespaces 中配合 GitHub Copilot 试用了它。'}
 ];
 return {rows,part,scenes};
})();
