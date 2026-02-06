// export default (filename, blob) => {
//     const downloadLink = document.createElement('a');
//     document.body.appendChild(downloadLink);

//     // Use special ms version if available to get it working on Edge.
//     if (navigator.msSaveOrOpenBlob) {
//         navigator.msSaveOrOpenBlob(blob, filename);
//         return;
//     }
//     //uploadurl定义
//     var uploadurl;
//     //设置BLOG转化为文件
//     var file = new File([blob], "strach.sb3", {
//         type: blob.type,
//         lastModified: Date.now()
//     });
//     const updateurl = "https://mqtt.qutaojiao.com/fota/api/saveYun.php"
//     //设置转化为FORMDATA提交
//     var tempdata = new FormData();
//     tempdata.append("fileInfo", file);
//     console.log(file);
//     console.log(tempdata);
//     // fetch(updateurl,{
//     //     method: 'POST',

//     //     body:tempdata,
//     // }).then(function(response){
//     //     console.log(response);
//     // })
//     fetch(updateurl, {
//             method: 'post',
//             body: tempdata,
//             // headers:{
//             //     'Content-Type': 'application/json'
//             // }
//         })
//         .then(function (response) {
//             this.props.onShowSaveErrorAlert();
//             return response.text();
//         })
//         .then(function (myJson) {
//             console.log(JSON.parse(myJson));
//             alert("保存成功");
//             this.finishedYunSaving();
//         });

        

//     // let url = window.URL.createObjectURL(blob);
//     // downloadLink.href = url;
//     // downloadLink.download = filename;
//     // downloadLink.type = blob.type;
//     // downloadLink.click();
//     // window.URL.revokeObjectURL(url);
//     // document.body.removeChild(downloadLink);
// };
