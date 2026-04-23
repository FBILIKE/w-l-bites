const cloud = require('wx-server-sdk');
cloud.init({ env: 'line-dog-menu-d3gmzmqtc9f23ce26' });

exports.main = async (event, context) => {
  const { text, imageBase64 } = event;
  
  if (!text && !imageBase64) {
    return { name: '', price: '', description: '' };
  }

  try {
    let promptContent = '';
    
    if (imageBase64) {
      promptContent = [
        {
          type: 'text',
          text: '请识别这张图片中的所有文字内容，然后从中提取菜品名称、价格和描述信息。以纯JSON格式返回，不要包含任何其他文字。格式：{"name":"菜名","price":"价格(仅数字)","description":"描述"}。如果某项不存在，返回空字符串。'
        },
        {
          type: 'image_url',
          image_url: { url: imageBase64 }
        }
      ];
    } else {
      promptContent = [
        {
          type: 'text',
          text: `你是一个菜谱信息提取助手。从用户输入的文本中提取菜品名称、价格、描述。以纯JSON格式返回，不要包含任何其他文字。格式：{"name":"菜名","price":"价格(仅数字，若无则为空)","description":"描述"}。如果某项不存在，返回空字符串。\n\n用户输入的文本：\n${text}`
        }
      ];
    }

    const response = await cloud.openapi.cloudbase.request({
      url: 'https://api.deepseek.com/v1/chat/completions',
      method: 'POST',
      header: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer sk-a8b0ec2a3f8349758cf247edb6a6f25c'
      },
      data: {
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: promptContent }],
        temperature: 0.1,
        max_tokens: 500
      }
    });

    const content = response.data.choices[0].message.content;
    console.log('AI 原始返回内容:', content);

    // 增强 JSON 提取：尝试多种方式
    let result = { name: '', price: '', description: '' };
    
    // 方式1：直接匹配 {...}
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        result = JSON.parse(jsonMatch[0]);
      } catch (e) {
        console.warn('JSON解析失败，尝试修复');
      }
    }
    
    // 方式2：如果解析失败，尝试手动提取字段
    if (!result.name) {
      const nameMatch = content.match(/"name"\s*:\s*"([^"]*)"/);
      if (nameMatch) result.name = nameMatch[1];
      const priceMatch = content.match(/"price"\s*:\s*"([^"]*)"/);
      if (priceMatch) result.price = priceMatch[1];
      const descMatch = content.match(/"description"\s*:\s*"([^"]*)"/);
      if (descMatch) result.description = descMatch[1];
    }

    console.log('最终解析结果:', result);
    return result;
  } catch (err) {
    console.error('AI解析失败', err);
    return { name: '', price: '', description: '' };
  }
};