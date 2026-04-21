const cloud = require('wx-server-sdk');
cloud.init({ env: line-dog-menu-d3gmzmqtc9f23ce26 });

exports.main = async (event, context) => {
  const { text } = event;
  if (!text) return { name: '', price: '', description: '' };

  try {
    const response = await cloud.openapi.cloudbase.request({
      url: 'https://api.deepseek.com/v1/chat/completions',
      method: 'POST',
      header: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer sk-a8b0ec2a3f8349758cf247edb6a6f25c'   // 👈 已填入真实 Key
      },
      data: {
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: '你是一个菜谱信息提取助手。从用户输入的文本中提取菜品名称、价格、描述。以纯JSON格式返回，不要包含任何其他文字。格式：{"name":"菜名","price":"价格(仅数字)","description":"描述"}。如果某项不存在，返回空字符串。'
          },
          {
            role: 'user',
            content: text
          }
        ],
        temperature: 0.1,
        max_tokens: 300
      }
    });

    const content = response.data.choices[0].message.content;
    console.log('AI 返回内容:', content);

    // 提取 JSON（防止 AI 在前后添加说明文字）
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const jsonStr = jsonMatch ? jsonMatch[0] : content;
    const result = JSON.parse(jsonStr);

    return {
      name: result.name || '',
      price: result.price || '',
      description: result.description || ''
    };
  } catch (err) {
    console.error('AI解析失败', err);
    return { name: '', price: '', description: '' };
  }
};