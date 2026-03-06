const { recognizeImage } = require('../../utils/ocr.js')
const { parseDeviceInfo } = require('../../utils/parser.js')

Page({
  data: {
    loading: false,
    loadingText: '正在识别...',
    recentRecords: [],
    ocrMode: 'mock' // mock, plugin, baidu, tencent, backend
  },

  onShow() {
    this.loadRecentRecords()
  },

  // 拍照
  takePhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera'],
      success: (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath
        this.processImage(tempFilePath)
      },
      fail: (err) => {
        if (err.errMsg && err.errMsg.includes('cancel')) return
        wx.showToast({ title: '拍照失败', icon: 'none' })
      }
    })
  },

  // 从相册选择
  chooseFromAlbum() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      success: (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath
        this.processImage(tempFilePath)
      },
      fail: (err) => {
        if (err.errMsg && err.errMsg.includes('cancel')) return
        wx.showToast({ title: '选择图片失败', icon: 'none' })
      }
    })
  },

  // 处理图片
  async processImage(imagePath) {
    this.setData({ loading: true, loadingText: '正在识别图片...' })

    try {
      // 步骤1：OCR识别
      const ocrResult = await recognizeImage(imagePath)
      
      if (!ocrResult.success) {
        throw new Error('识别失败')
      }

      // 如果是模拟模式且没有返回文本，提示用户
      if (ocrResult.isMock && !ocrResult.text) {
        this.setData({ loading: false })
        wx.showModal({
          title: 'OCR未配置',
          content: '当前使用模拟识别，请配置OCR服务或手动输入设备信息',
          showCancel: true,
          cancelText: '手动输入',
          confirmText: '查看配置说明',
          success: (res) => {
            if (res.confirm) {
              // 显示OCR配置说明
              this.showOCRConfigGuide()
            } else {
              // 跳转到手动输入页面
              this.goToManualInput(imagePath)
            }
          }
        })
        return
      }

      this.setData({ loadingText: '正在解析信息...' })

      // 步骤2：解析设备信息
      const deviceInfo = parseDeviceInfo(ocrResult.text)
      
      // 保存图片路径和原始OCR文本
      deviceInfo.imagePath = imagePath
      deviceInfo.ocrText = ocrResult.text

      // 步骤3：显示识别结果预览
      this.setData({ loading: false })
      
      // 显示识别结果摘要
      const recognizedFields = []
      if (deviceInfo.deviceName) recognizedFields.push('设备名称')
      if (deviceInfo.serialNumber) recognizedFields.push('序列号')
      if (deviceInfo.imei) recognizedFields.push('IMEI')
      if (deviceInfo.model) recognizedFields.push('型号')
      
      const summary = recognizedFields.length > 0 
        ? `已识别: ${recognizedFields.join('、')}`
        : '未能自动识别设备信息，请手动填写'

      wx.showModal({
        title: '识别完成',
        content: summary,
        confirmText: '查看详情',
        cancelText: '重新识别',
        success: (res) => {
          if (res.confirm) {
            // 跳转到识别结果页
            wx.navigateTo({
              url: '/pages/recognize/recognize?data=' + encodeURIComponent(JSON.stringify(deviceInfo))
            })
          }
        }
      })

    } catch (error) {
      console.error('处理图片失败:', error)
      this.setData({ loading: false })
      
      wx.showModal({
        title: '识别失败',
        content: error.message || '无法识别图片内容，请手动填写',
        showCancel: true,
        cancelText: '取消',
        confirmText: '手动填写',
        success: (res) => {
          if (res.confirm) {
            this.goToManualInput(imagePath)
          }
        }
      })
    }
  },

  // 跳转到手动输入
  goToManualInput(imagePath) {
    const emptyData = {
      imagePath: imagePath,
      seizureTime: formatDateTime(new Date())
    }
    wx.navigateTo({
      url: '/pages/recognize/recognize?data=' + encodeURIComponent(JSON.stringify(emptyData))
    })
  },

  // 显示OCR配置说明
  showOCRConfigGuide() {
    wx.showModal({
      title: 'OCR配置说明',
      content: '请编辑 utils/ocr.js 文件，选择以下方式之一配置OCR服务：\n\n1. 微信小程序OCR插件（推荐）\n2. 百度OCR API\n3. 腾讯OCR API\n4. 自建后端转发\n\n详细说明请查看README.md',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  // 加载最近记录
  loadRecentRecords() {
    const records = wx.getStorageSync('seizureRecords') || []
    this.setData({ recentRecords: records.slice(0, 3) })
  },

  // 查看记录详情
  viewRecord(e) {
    const record = e.currentTarget.dataset.record
    wx.navigateTo({
      url: '/pages/recognize/recognize?data=' + encodeURIComponent(JSON.stringify(record)) + '&readonly=true'
    })
  },

  // 跳转到记录列表
  goToRecords() {
    wx.switchTab({
      url: '/pages/record/record'
    })
  },

  // 格式化时间
  formatTime(timeStr) {
    if (!timeStr) return '-'
    const date = new Date(timeStr)
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    return `${month}-${day}`
  }
})

// 格式化日期时间
function formatDateTime(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}
