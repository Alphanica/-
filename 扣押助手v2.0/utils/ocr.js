/**
 * OCR识别服务
 * 支持多种OCR接入方式
 */

// OCR配置 - 请根据实际情况配置
const OCR_CONFIG = {
  // 方式1：微信小程序OCR插件（推荐，需要先在微信公众平台申请）
  // 插件AppID: wx4418e0296746f5d2 (腾讯OCR)
  usePlugin: false,
  
  // 方式2：百度OCR API
  // 申请地址: https://ai.baidu.com/tech/ocr
  useBaidu: true,
  baiduApiKey: '7QsuwfpKVoiYv7ubqRdU09Do',
  baiduSecretKey: 'hdgH9CAcMGJNjU3aVNXcpCueiyFDfrSy',
  
  // 方式3：腾讯OCR API
  // 申请地址: https://cloud.tencent.com/product/ocr
  useTencent: false,
  tencentSecretId: '',
  tencentSecretKey: '',
  
  // 方式4：后端转发（推荐，自己搭建后端调用OCR）
  useBackend: false,
  backendUrl: 'https://your-api.com/ocr'
}

/**
 * 主识别函数
 * @param {string} imagePath - 图片本地路径
 * @returns {Promise<Object>} 识别结果
 */
function recognizeImage(imagePath) {
  return new Promise((resolve, reject) => {
    // 优先使用真实OCR服务
    if (OCR_CONFIG.usePlugin) {
      recognizeWithPlugin(imagePath).then(resolve).catch(reject)
    } else if (OCR_CONFIG.useBaidu) {
      recognizeWithBaidu(imagePath).then(resolve).catch(reject)
    } else if (OCR_CONFIG.useTencent) {
      recognizeWithTencent(imagePath).then(resolve).catch(reject)
    } else if (OCR_CONFIG.useBackend) {
      recognizeWithBackend(imagePath).then(resolve).catch(reject)
    } else {
      // 无配置时使用模拟识别（演示用）
      mockRecognize(imagePath).then(resolve).catch(reject)
    }
  })
}

/**
 * 方式1：微信小程序OCR插件
 */
function recognizeWithPlugin(imagePath) {
  return new Promise((resolve, reject) => {
    // 获取插件实例
    const ocrPlugin = requirePlugin('ocrPlugin')
    
    ocrPlugin.ocr({
      imgPath: imagePath,
      success: (res) => {
        if (res.code === 0) {
          resolve({
            success: true,
            text: extractTextFromPluginResult(res),
            raw: res
          })
        } else {
          reject(new Error(res.msg || '识别失败'))
        }
      },
      fail: (err) => {
        reject(new Error('OCR插件调用失败: ' + JSON.stringify(err)))
      }
    })
  })
}

/**
 * 方式2：百度OCR API
 */
function recognizeWithBaidu(imagePath) {
  return new Promise((resolve, reject) => {
    // 先获取access_token
    wx.request({
      url: `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${OCR_CONFIG.baiduApiKey}&client_secret=${OCR_CONFIG.baiduSecretKey}`,
      method: 'POST',
      success: (tokenRes) => {
        if (!tokenRes.data.access_token) {
          reject(new Error('获取百度Token失败'))
          return
        }
        
        // 读取图片为base64
        wx.getFileSystemManager().readFile({
          filePath: imagePath,
          encoding: 'base64',
          success: (fileRes) => {
            // 调用百度OCR
            wx.request({
              url: `https://aip.baidubce.com/rest/2.0/ocr/v1/general_basic?access_token=${tokenRes.data.access_token}`,
              method: 'POST',
              header: {
                'Content-Type': 'application/x-www-form-urlencoded'
              },
              data: {
                image: fileRes.data,
                language_type: 'CHN_ENG'
              },
              success: (ocrRes) => {
                if (ocrRes.data.words_result) {
                  const text = ocrRes.data.words_result.map(w => w.words).join('\n')
                  resolve({
                    success: true,
                    text: text,
                    raw: ocrRes.data
                  })
                } else {
                  reject(new Error('百度OCR识别失败'))
                }
              },
              fail: reject
            })
          },
          fail: reject
        })
      },
      fail: reject
    })
  })
}

/**
 * 方式3：腾讯OCR API
 */
function recognizeWithTencent(imagePath) {
  return new Promise((resolve, reject) => {
    // 读取图片为base64
    wx.getFileSystemManager().readFile({
      filePath: imagePath,
      encoding: 'base64',
      success: (fileRes) => {
        // 生成签名（简化版，实际需要按腾讯规范生成）
        const timestamp = Math.floor(Date.now() / 1000)
        const params = {
          Action: 'GeneralBasicOCR',
          Version: '2018-11-19',
          Region: 'ap-guangzhou',
          ImageBase64: fileRes.data,
          Timestamp: timestamp,
          SecretId: OCR_CONFIG.tencentSecretId
        }
        
        wx.request({
          url: 'https://ocr.tencentcloudapi.com',
          method: 'POST',
          header: {
            'Content-Type': 'application/json',
            'Authorization': generateTencentSignature(params)
          },
          data: params,
          success: (res) => {
            if (res.data.Response && res.data.Response.TextDetections) {
              const text = res.data.Response.TextDetections.map(t => t.DetectedText).join('\n')
              resolve({
                success: true,
                text: text,
                raw: res.data
              })
            } else {
              reject(new Error('腾讯OCR识别失败'))
            }
          },
          fail: reject
        })
      },
      fail: reject
    })
  })
}

/**
 * 方式4：后端转发
 */
function recognizeWithBackend(imagePath) {
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: OCR_CONFIG.backendUrl,
      filePath: imagePath,
      name: 'file',
      success: (res) => {
        try {
          const data = JSON.parse(res.data)
          if (data.success) {
            resolve({
              success: true,
              text: data.text || data.data?.text,
              raw: data
            })
          } else {
            reject(new Error(data.message || '后端识别失败'))
          }
        } catch (e) {
          reject(new Error('解析后端响应失败'))
        }
      },
      fail: (err) => {
        reject(new Error('上传失败: ' + err.errMsg))
      }
    })
  })
}

/**
 * 生成腾讯签名（简化版）
 */
function generateTencentSignature(params) {
  // 实际需要按腾讯API规范实现签名算法
  // 参考: https://cloud.tencent.com/document/api/866/33525
  return ''
}

/**
 * 从插件结果提取文本
 */
function extractTextFromPluginResult(res) {
  if (res.data && res.data.ocr_response) {
    return res.data.ocr_response.map(item => item.text).join('\n')
  }
  return ''
}

/**
 * 模拟识别（用于演示）
 */
function mockRecognize(imagePath) {
  return new Promise((resolve) => {
    setTimeout(() => {
      // 这里可以返回一些测试数据
      resolve({
        success: true,
        text: '',
        isMock: true
      })
    }, 1000)
  })
}

module.exports = {
  recognizeImage,
  OCR_CONFIG
}
wx.chooseImage({
  count: 1,
  success: function(res) {
    // 调用 OCR 服务
    wx.serviceMarket.invokeService({
      service: 'some_service_id',
      api: 'test',
      data: {
        type: 'x',
        name: 'y',
      },
    }).then(res => {
      console.log('invokeService success', res)
    }).catch(err => {
      console.error('invokeService fail', err)
    })
  },
  fail: function(err) {
    console.error(err)
  },
})
